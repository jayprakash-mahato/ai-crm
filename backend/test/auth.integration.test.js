import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import app from "../app.js";
import { env } from "../config/env.js";
import { REFRESH_TOKEN_COOKIE } from "../config/auth.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { Activity } from "../models/Activity.js";
import { Lead } from "../models/Lead.js";
import { Task } from "../models/Task.js";
import { User } from "../models/User.js";
import { createHash } from "node:crypto";
import { getTenantSalesMetrics } from "../services/sales-insights.service.js";

const testMongoUri = process.env.TEST_MONGO_URI;
if (testMongoUri) {
  const uri = new URL(testMongoUri);
  const databaseName = uri.pathname.slice(1).split("?")[0];
  if (
    uri.protocol !== "mongodb:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(uri.hostname) ||
    !databaseName.endsWith("_test")
  ) {
    throw new Error(
      "TEST_MONGO_URI must point to a local MongoDB database ending in _test",
    );
  }
}

const cookieFrom = (response) => {
  const cookie = response.headers.get("set-cookie");
  assert.ok(cookie, "expected Set-Cookie response header");
  assert.match(cookie, new RegExp(`^${REFRESH_TOKEN_COOKIE}=`));
  assert.match(cookie, /HttpOnly/i);
  assert.match(
    cookie,
    new RegExp(`SameSite=${env.refreshTokenSameSite}`, "i"),
  );
  assert.match(cookie, new RegExp(`Path=/api/auth`, "i"));
  const maxAge = Number(cookie.match(/Max-Age=(\d+)/i)?.[1]);
  assert.ok(maxAge > 2591990 && maxAge <= 2592000);
  if (env.nodeEnv === "production" || env.refreshTokenSameSite === "none") {
    assert.match(cookie, /Secure/i);
  }
  return cookie.split(";", 1)[0];
};

const accessTokenFrom = (body) => {
  assert.equal(typeof body.token, "string");
  return body.token;
};

test(
  "admin login, refresh rotation, replay revocation, and logout APIs",
  { skip: !testMongoUri && "Set TEST_MONGO_URI to run MongoDB auth integration tests" },
  async (t) => {
    await mongoose.connect(testMongoUri);
    await mongoose.connection.dropDatabase();
    await Promise.all([User.init(), RefreshToken.init()]);

    const server = app.listen(0, "127.0.0.1");
    t.after(async () => {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const origin = new URL(env.clientUrl).origin;
    const send = (path, { method = "GET", body, token, cookie, requestOrigin = origin } = {}) => {
      const headers = { origin: requestOrigin };
      if (token) headers.authorization = `Bearer ${token}`;
      if (cookie) headers.cookie = cookie;
      if (body !== undefined) headers["content-type"] = "application/json";
      return fetch(`${baseUrl}/api/auth${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    };
    const credentials = {
      name: "Auth Test Owner",
      email: `auth-test-${Date.now()}@example.com`,
      password: "Asecurepassword123",
    };

    await User.create({ ...credentials, role: "owner" });
    const adminLogin = await send("/login", {
      method: "POST",
      body: { email: credentials.email, password: credentials.password },
    });
    assert.equal(adminLogin.status, 200);
    const registeredBody = await adminLogin.json();
    assert.equal(registeredBody.success, true);
    assert.equal("password" in registeredBody.user, false);
    assert.equal("refreshToken" in registeredBody, false);
    const registrationCookie = cookieFrom(adminLogin);
    const registrationAccessToken = accessTokenFrom(registeredBody);
    const accessClaims = jwt.decode(registrationAccessToken);
    assert.equal(typeof accessClaims.sid, "string");
    assert.equal(accessClaims.exp - accessClaims.iat, 15 * 60);
    const user = await User.findById(registeredBody.user._id).select("+password");
    assert.notEqual(user.password, credentials.password);
    assert.equal(await user.matchPassword(credentials.password), true);

    const otherOwnerCredentials = {
      name: "Other Workspace Owner",
      email: `other-owner-${Date.now()}@example.com`,
      password: "Asecurepassword123",
    };
    await User.create({ ...otherOwnerCredentials, role: "owner" });
    const otherOwnerLogin = await send("/login", {
      method: "POST",
      body: {
        email: otherOwnerCredentials.email,
        password: otherOwnerCredentials.password,
      },
    });
    assert.equal(otherOwnerLogin.status, 200);
    const otherOwnerBody = await otherOwnerLogin.json();
    const otherOwnerToken = accessTokenFrom(otherOwnerBody);

    const ownerHeaders = {
      authorization: `Bearer ${registrationAccessToken}`,
      "content-type": "application/json",
    };
    const foreignWorkspaceUserResponse = await fetch(
      `${baseUrl}/api/users`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${otherOwnerToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: "Foreign Workspace User",
          email: `foreign-user-${Date.now()}@example.com`,
          password: "Asecurepassword123",
        }),
      },
    );
    assert.equal(foreignWorkspaceUserResponse.status, 201);
    const foreignWorkspaceUserBody = await foreignWorkspaceUserResponse.json();

    const createWorkspaceUser = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({
        name: "Workspace User",
        email: `workspace-user-${Date.now()}@example.com`,
        password: "Asecurepassword123",
      }),
    });
    assert.equal(createWorkspaceUser.status, 201);
    const workspaceUserBody = await createWorkspaceUser.json();
    assert.equal(workspaceUserBody.user.role, "user");
    assert.equal(workspaceUserBody.user.ownerId, registeredBody.user._id);
    assert.equal("password" in workspaceUserBody.user, false);

    const ownerUpdatesWorkspaceUser = await fetch(
      `${baseUrl}/api/users/${workspaceUserBody.user._id}`,
      {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ company: "Managed Workspace" }),
      },
    );
    assert.equal(ownerUpdatesWorkspaceUser.status, 200);
    assert.equal(
      (await ownerUpdatesWorkspaceUser.json()).user.company,
      "Managed Workspace",
    );
    const ownerPromotionAttempt = await fetch(
      `${baseUrl}/api/users/${workspaceUserBody.user._id}`,
      {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ role: "owner" }),
      },
    );
    assert.equal(ownerPromotionAttempt.status, 400);
    const crossTenantUserUpdate = await fetch(
      `${baseUrl}/api/users/${foreignWorkspaceUserBody.user._id}`,
      {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ company: "Should not change" }),
      },
    );
    assert.equal(crossTenantUserUpdate.status, 404);

    const listWorkspaceUsers = await fetch(`${baseUrl}/api/users`, {
      headers: ownerHeaders,
    });
    assert.equal(listWorkspaceUsers.status, 200);
    assert.equal((await listWorkspaceUsers.json()).count, 2);

    const workspaceUserLogin = await send("/login", {
      method: "POST",
      body: {
        email: workspaceUserBody.user.email,
        password: "Asecurepassword123",
      },
    });
    assert.equal(workspaceUserLogin.status, 200);
    const workspaceUserAccessToken = accessTokenFrom(
      await workspaceUserLogin.json(),
    );
    const workspaceUserHeaders = {
      authorization: `Bearer ${workspaceUserAccessToken}`,
      "content-type": "application/json",
    };

    const invalidLeadSummaryId = await fetch(
      `${baseUrl}/api/ai/lead-summary`,
      {
        method: "POST",
        headers: workspaceUserHeaders,
        body: JSON.stringify({ leadId: "not-an-object-id" }),
      },
    );
    assert.equal(invalidLeadSummaryId.status, 400);
    const invalidEmailPurpose = await fetch(
      `${baseUrl}/api/ai/generate-email`,
      {
        method: "POST",
        headers: workspaceUserHeaders,
        body: JSON.stringify({
          leadId: "0123456789abcdef01234567",
          purpose: "Sales pitch",
          tone: "Friendly",
        }),
      },
    );
    assert.equal(invalidEmailPurpose.status, 400);
    const invalidEmailTone = await fetch(
      `${baseUrl}/api/ai/generate-email`,
      {
        method: "POST",
        headers: workspaceUserHeaders,
        body: JSON.stringify({
          leadId: "0123456789abcdef01234567",
          purpose: "Follow-up",
          tone: "Casual",
        }),
      },
    );
    assert.equal(invalidEmailTone.status, 400);

    const invalidAiSchema = await fetch(
      `${baseUrl}/api/ai/generate-structured`,
      {
        method: "POST",
        headers: workspaceUserHeaders,
        body: JSON.stringify({
          prompt: "Return an object",
          schema: { type: "object", $ref: "https://example.invalid/schema" },
        }),
      },
    );
    assert.equal(invalidAiSchema.status, 400);
    if (!env.geminiApiKey) {
      const missingGeminiConfiguration = await fetch(
        `${baseUrl}/api/ai/generate-structured`,
        {
          method: "POST",
          headers: workspaceUserHeaders,
          body: JSON.stringify({
            prompt: "Return an object",
            schema: {
              type: "object",
              properties: { result: { type: "string" } },
              required: ["result"],
            },
          }),
        },
      );
      assert.equal(missingGeminiConfiguration.status, 503);
    }

    const userCanListAssignees = await fetch(
      `${baseUrl}/api/users/assignees`,
      { headers: workspaceUserHeaders },
    );
    assert.equal(userCanListAssignees.status, 200);
    assert.equal((await userCanListAssignees.json()).count, 2);

    const forbiddenUsersList = await fetch(`${baseUrl}/api/users`, {
      headers: workspaceUserHeaders,
    });
    assert.equal(forbiddenUsersList.status, 403);
    const forbiddenUserCreation = await fetch(`${baseUrl}/api/users`, {
      method: "POST",
      headers: workspaceUserHeaders,
      body: JSON.stringify({
        name: "Unauthorized User",
        email: `unauthorized-${Date.now()}@example.com`,
        password: "Asecurepassword123",
      }),
    });
    assert.equal(forbiddenUserCreation.status, 403);
    const forbiddenUserUpdate = await fetch(
      `${baseUrl}/api/users/${workspaceUserBody.user._id}`,
      {
        method: "PATCH",
        headers: workspaceUserHeaders,
        body: JSON.stringify({ isActive: false }),
      },
    );
    assert.equal(forbiddenUserUpdate.status, 403);
    const forbiddenAnalytics = await fetch(
      `${baseUrl}/api/analytics/overview`,
      { headers: workspaceUserHeaders },
    );
    assert.equal(forbiddenAnalytics.status, 403);
    const ownerAnalytics = await fetch(
      `${baseUrl}/api/analytics/overview`,
      { headers: ownerHeaders },
    );
    assert.equal(ownerAnalytics.status, 200);
    const emptyAnalyticsBody = await ownerAnalytics.json();
    assert.deepEqual(emptyAnalyticsBody.stats, {
      totalLeads: 0,
      newLeads: 0,
      wonDeals: 0,
      lostDeals: 0,
      pipelineValue: 0,
      revenueWon: 0,
    });
    assert.equal(emptyAnalyticsBody.charts.pipelineEngagement.length, 5);
    assert.ok(
      emptyAnalyticsBody.charts.pipelineEngagement.every(
        (stage) => stage.count === 0 && stage.value === 0,
      ),
    );
    assert.deepEqual(emptyAnalyticsBody.charts.leadsBySource, []);
    assert.equal(emptyAnalyticsBody.charts.leadTrend.length, 6);
    assert.equal(emptyAnalyticsBody.charts.revenueTrend.length, 6);
    assert.ok(Array.isArray(emptyAnalyticsBody.recentActivity));

    const createdLead = await fetch(`${baseUrl}/api/leads`, {
      method: "POST",
      headers: workspaceUserHeaders,
      body: JSON.stringify({ name: "Workspace Scoped Lead" }),
    });
    assert.equal(createdLead.status, 201);
    const createdLeadBody = await createdLead.json();
    assert.equal(createdLeadBody.lead.ownerId, registeredBody.user._id);
    const initialSalesMetrics = await getTenantSalesMetrics(
      new mongoose.Types.ObjectId(registeredBody.user._id),
    );
    assert.equal(initialSalesMetrics.totalLeads, 1);
    assert.equal(initialSalesMetrics.leadConversionRate, 0);
    assert.deepEqual(initialSalesMetrics.pipelineStageDistribution[0], {
      stage: "New",
      count: 1,
      value: 0,
    });
    assert.equal(initialSalesMetrics.openDealValues.total, 0);
    assert.equal(initialSalesMetrics.overdueFollowUpTasks, 0);
    assert.ok(initialSalesMetrics.recentActivity.total >= 1);
    assert.equal("name" in initialSalesMetrics.leadSources[0], false);
    const metricsOwnerId = new mongoose.Types.ObjectId(
      registeredBody.user._id,
    );
    const metricFixtureLeads = await Lead.create([
      {
        ownerId: metricsOwnerId,
        createdBy: metricsOwnerId,
        updatedBy: metricsOwnerId,
        name: "Metrics Won Fixture",
        status: "Won",
        source: "Referral",
        value: 300,
      },
      {
        ownerId: metricsOwnerId,
        createdBy: metricsOwnerId,
        updatedBy: metricsOwnerId,
        name: "Metrics Lost Fixture",
        status: "Lost",
        source: "Other",
        value: 100,
      },
      {
        ownerId: metricsOwnerId,
        createdBy: metricsOwnerId,
        updatedBy: metricsOwnerId,
        name: "Metrics Open Fixture",
        status: "Qualified",
        source: "Website",
        value: 500,
      },
    ]);
    try {
      const metricTask = await Task.create({
        ownerId: metricsOwnerId,
        createdBy: metricsOwnerId,
        title: "Metrics overdue fixture",
        status: "Open",
        dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
        leadId: metricFixtureLeads[2]._id,
      });
      await Activity.create({
        ownerId: metricsOwnerId,
        actorId: metricsOwnerId,
        entityType: "lead",
        entityId: metricFixtureLeads[0]._id,
        action: "metrics_fixture",
        summary: "Aggregation test fixture",
      });

      const populatedSalesMetrics = await getTenantSalesMetrics(metricsOwnerId);
      assert.equal(populatedSalesMetrics.totalLeads, 4);
      assert.equal(populatedSalesMetrics.leadConversionRate, 25);
      assert.deepEqual(populatedSalesMetrics.wonDeals, {
        count: 1,
        value: 300,
      });
      assert.deepEqual(populatedSalesMetrics.lostDeals, {
        count: 1,
        value: 100,
      });
      assert.equal(populatedSalesMetrics.openDealValues.total, 500);
      assert.equal(populatedSalesMetrics.overdueFollowUpTasks, 1);
      assert.ok(
        populatedSalesMetrics.recentActivity.breakdown.some(
          (item) =>
            item.action === "metrics_fixture" &&
            item.entityType === "lead" &&
            item.count === 1,
        ),
      );
      assert.ok(
        populatedSalesMetrics.leadSources.some(
          (source) => source.source === "Referral" && source.count === 1,
        ),
      );
      await metricTask.deleteOne();
    } finally {
      await Promise.all([
        Lead.deleteMany({
          _id: { $in: metricFixtureLeads.map((lead) => lead._id) },
        }),
        Task.deleteMany({ leadId: { $in: metricFixtureLeads.map((lead) => lead._id) } }),
        Activity.deleteMany({
          entityId: { $in: metricFixtureLeads.map((lead) => lead._id) },
          action: "metrics_fixture",
        }),
      ]);
    }
    if (!env.geminiApiKey) {
      const ownerSalesInsights = await fetch(
        `${baseUrl}/api/ai/sales-insights`,
        { method: "POST", headers: ownerHeaders },
      );
      assert.equal(ownerSalesInsights.status, 503);
    }
    const ownerLeadList = await fetch(`${baseUrl}/api/leads`, {
      headers: ownerHeaders,
    });
    assert.equal(ownerLeadList.status, 200);
    assert.equal((await ownerLeadList.json()).total, 1);

    const canonicalLead = async (lead) =>
      fetch(`${baseUrl}/api/leads`, {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify(lead),
      });
    const searchLeadOne = await canonicalLead({
      name: "Needle Alpha",
      email: `needle-alpha-${Date.now()}@example.com`,
      company: "Acme",
      jobTitle: "Sales Director",
      stage: "Qualified",
      priority: "High",
      source: "Website",
      estimatedValue: 900,
      description: "First searchable record",
      assignedTo: workspaceUserBody.user._id,
    });
    assert.equal(searchLeadOne.status, 201);
    const searchLeadOneBody = await searchLeadOne.json();
    assert.equal(searchLeadOneBody.lead.jobTitle, "Sales Director");
    assert.equal(searchLeadOneBody.lead.stage, "Qualified");
    assert.equal(searchLeadOneBody.lead.estimatedValue, 900);
    assert.equal(searchLeadOneBody.lead.description, "First searchable record");
    assert.equal(searchLeadOneBody.lead.createdBy, registeredBody.user._id);
    assert.equal(searchLeadOneBody.lead.assignedTo, workspaceUserBody.user._id);

    const searchLeadTwo = await canonicalLead({
      name: "Beta Opportunity",
      email: `beta-opportunity-${Date.now()}@example.com`,
      company: "Needle Group",
      jobTitle: "VP Sales",
      stage: "Qualified",
      priority: "High",
      source: "Website",
      estimatedValue: 1400,
      description: "=2+2",
    });
    assert.equal(searchLeadTwo.status, 201);
    const searchLeadTwoBody = await searchLeadTwo.json();

    const filteredPageOne = await fetch(
      `${baseUrl}/api/leads?q=needle&stage=Qualified&priority=High&source=Website&sortBy=estimatedValue&sortOrder=desc&limit=1&page=1`,
      { headers: ownerHeaders },
    );
    assert.equal(filteredPageOne.status, 200);
    const filteredPageOneBody = await filteredPageOne.json();
    assert.equal(filteredPageOneBody.total, 2);
    assert.equal(filteredPageOneBody.page, 1);
    assert.equal(filteredPageOneBody.pages, 2);
    assert.equal(filteredPageOneBody.leads[0]._id, searchLeadTwoBody.lead._id);

    const filteredPageTwo = await fetch(
      `${baseUrl}/api/leads?q=needle&stage=Qualified&priority=High&source=Website&sortBy=estimatedValue&sortOrder=desc&limit=1&page=2`,
      { headers: ownerHeaders },
    );
    assert.equal(filteredPageTwo.status, 200);
    assert.equal(
      (await filteredPageTwo.json()).leads[0]._id,
      searchLeadOneBody.lead._id,
    );

    const createContact = (headers, contact) =>
      fetch(`${baseUrl}/api/contacts`, {
        method: "POST",
        headers,
        body: JSON.stringify(contact),
      });
    const ownerContactResponse = await createContact(ownerHeaders, {
      name: "Contact Needle One",
      email: `contact-one-${Date.now()}@example.com`,
      company: "Contact One Inc",
      tags: ["vip"],
      isFavorite: true,
    });
    assert.equal(ownerContactResponse.status, 201);
    const ownerContactBody = await ownerContactResponse.json();
    assert.equal(ownerContactBody.contact.ownerId, registeredBody.user._id);
    assert.equal(ownerContactBody.contact.createdBy, registeredBody.user._id);
    assert.equal(ownerContactBody.contact.isFavorite, true);
    const forgedContactOwnership = await createContact(workspaceUserHeaders, {
      name: "Forged Contact",
      ownerId: otherOwnerBody.user._id,
    });
    assert.equal(forgedContactOwnership.status, 400);
    const ownContactRead = await fetch(
      `${baseUrl}/api/contacts/${ownerContactBody.contact._id}`,
      { headers: ownerHeaders },
    );
    assert.equal(ownContactRead.status, 200);
    assert.equal((await ownContactRead.json()).contact.name, "Contact Needle One");

    const workspaceContactResponse = await createContact(workspaceUserHeaders, {
      name: "Contact Needle Two",
      email: `contact-two-${Date.now()}@example.com`,
      company: "Contact Two Inc",
      tags: ["partner"],
      isFavorite: false,
    });
    assert.equal(workspaceContactResponse.status, 201);
    const workspaceContactBody = await workspaceContactResponse.json();
    assert.equal(workspaceContactBody.contact.ownerId, registeredBody.user._id);
    assert.equal(workspaceContactBody.contact.createdBy, workspaceUserBody.user._id);

    const contactPage = await fetch(
      `${baseUrl}/api/contacts?q=Needle&limit=1&page=2&sortBy=name&sortOrder=asc`,
      { headers: ownerHeaders },
    );
    assert.equal(contactPage.status, 200);
    const contactPageBody = await contactPage.json();
    assert.equal(contactPageBody.total, 2);
    assert.equal(contactPageBody.pages, 2);
    assert.equal(contactPageBody.contacts[0]._id, workspaceContactBody.contact._id);

    const favoriteTagFilter = await fetch(
      `${baseUrl}/api/contacts?q=Needle&tags=vip&isFavorite=true`,
      { headers: workspaceUserHeaders },
    );
    assert.equal(favoriteTagFilter.status, 200);
    const favoriteTagFilterBody = await favoriteTagFilter.json();
    assert.equal(favoriteTagFilterBody.total, 1);
    assert.equal(
      favoriteTagFilterBody.contacts[0]._id,
      ownerContactBody.contact._id,
    );

    const contactSummary = await fetch(`${baseUrl}/api/contacts/summary`, {
      headers: workspaceUserHeaders,
    });
    assert.equal(contactSummary.status, 200);
    const contactSummaryBody = await contactSummary.json();
    assert.deepEqual(contactSummaryBody.summary.stats, {
      total: 2,
      favorites: 1,
      tagged: 2,
      companies: 2,
    });
    assert.deepEqual(contactSummaryBody.summary.tags, [
      { label: "partner", count: 1 },
      { label: "vip", count: 1 },
    ]);

    const updateWorkspaceContact = await fetch(
      `${baseUrl}/api/contacts/${ownerContactBody.contact._id}`,
      {
        method: "PATCH",
        headers: workspaceUserHeaders,
        body: JSON.stringify({ notes: "Updated by workspace member" }),
      },
    );
    assert.equal(updateWorkspaceContact.status, 200);
    assert.equal(
      (await updateWorkspaceContact.json()).contact.notes,
      "Updated by workspace member",
    );

    const linkedContactLead = await fetch(`${baseUrl}/api/leads`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({
        name: "Lead linked to contact",
        contactId: ownerContactBody.contact._id,
      }),
    });
    assert.equal(linkedContactLead.status, 201);
    const contactLeads = await fetch(
      `${baseUrl}/api/leads?contactId=${ownerContactBody.contact._id}`,
      { headers: ownerHeaders },
    );
    assert.equal(contactLeads.status, 200);
    assert.equal((await contactLeads.json()).total, 1);
    const invalidContactLeadFilter = await fetch(
      `${baseUrl}/api/leads?contactId=not-an-id`,
      { headers: ownerHeaders },
    );
    assert.equal(invalidContactLeadFilter.status, 400);

    const foreignContact = await createContact(
      { authorization: `Bearer ${otherOwnerToken}`, "content-type": "application/json" },
      { name: "Foreign Contact" },
    );
    assert.equal(foreignContact.status, 201);
    const foreignContactBody = await foreignContact.json();
    const crossTenantContactRead = await fetch(
      `${baseUrl}/api/contacts/${ownerContactBody.contact._id}`,
      { headers: { authorization: `Bearer ${otherOwnerToken}` } },
    );
    assert.equal(crossTenantContactRead.status, 404);
    const crossTenantContactUpdate = await fetch(
      `${baseUrl}/api/contacts/${ownerContactBody.contact._id}`,
      {
        method: "PATCH",
        headers: {
          authorization: `Bearer ${otherOwnerToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ name: "Unauthorized update" }),
      },
    );
    assert.equal(crossTenantContactUpdate.status, 404);
    const crossTenantContactDelete = await fetch(
      `${baseUrl}/api/contacts/${ownerContactBody.contact._id}`,
      {
        method: "DELETE",
        headers: { authorization: `Bearer ${otherOwnerToken}` },
      },
    );
    assert.equal(crossTenantContactDelete.status, 404);
    const foreignContactSummary = await fetch(
      `${baseUrl}/api/contacts/summary`,
      { headers: { authorization: `Bearer ${otherOwnerToken}` } },
    );
    assert.equal(
      (await foreignContactSummary.json()).summary.stats.total,
      1,
    );

    const blockedContactDelete = await fetch(
      `${baseUrl}/api/contacts/${ownerContactBody.contact._id}`,
      { method: "DELETE", headers: ownerHeaders },
    );
    assert.equal(blockedContactDelete.status, 409);
    const forbiddenUserContactDelete = await fetch(
      `${baseUrl}/api/contacts/${workspaceContactBody.contact._id}`,
      { method: "DELETE", headers: workspaceUserHeaders },
    );
    assert.equal(forbiddenUserContactDelete.status, 403);
    const deleteWorkspaceContact = await fetch(
      `${baseUrl}/api/contacts/${workspaceContactBody.contact._id}`,
      { method: "DELETE", headers: ownerHeaders },
    );
    assert.equal(deleteWorkspaceContact.status, 200);

    const linkedNoteResponse = await fetch(`${baseUrl}/api/notes`, {
      method: "POST",
      headers: workspaceUserHeaders,
      body: JSON.stringify({
        content: "Architecture review for the next milestone",
        leadId: searchLeadOneBody.lead._id,
        isPinned: true,
        tags: ["meeting"],
      }),
    });
    assert.equal(linkedNoteResponse.status, 201);
    const noteForSearchBody = await linkedNoteResponse.json();
    assert.equal(noteForSearchBody.note.ownerId, registeredBody.user._id);
    assert.equal(noteForSearchBody.note.createdBy, workspaceUserBody.user._id);
    assert.equal(noteForSearchBody.note.leadId, searchLeadOneBody.lead._id);
    assert.equal(noteForSearchBody.note.isPinned, true);

    const unlinkedNoteResponse = await fetch(`${baseUrl}/api/notes`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({
        content: "Unlinked internal reminders",
        isPinned: false,
      }),
    });
    assert.equal(unlinkedNoteResponse.status, 201);
    const unlinkedNoteBody = await unlinkedNoteResponse.json();

    const notePage = await fetch(
      `${baseUrl}/api/notes?limit=1&page=2&sortBy=createdAt&sortOrder=asc`,
      { headers: ownerHeaders },
    );
    assert.equal(notePage.status, 200);
    const notePageBody = await notePage.json();
    assert.equal(notePageBody.total, 2);
    assert.equal(notePageBody.pages, 2);
    assert.equal(notePageBody.notes.length, 1);

    const searchedPinnedNotes = await fetch(
      `${baseUrl}/api/notes?q=Architecture&isPinned=true&linked=true`,
      { headers: ownerHeaders },
    );
    assert.equal(searchedPinnedNotes.status, 200);
    const searchedPinnedNotesBody = await searchedPinnedNotes.json();
    assert.equal(searchedPinnedNotesBody.total, 1);
    assert.equal(
      searchedPinnedNotesBody.notes[0]._id,
      noteForSearchBody.note._id,
    );
    const unlinkedNotes = await fetch(
      `${baseUrl}/api/notes?linked=false`,
      { headers: ownerHeaders },
    );
    assert.equal((await unlinkedNotes.json()).total, 1);
    const invalidLinkedFilter = await fetch(
      `${baseUrl}/api/notes?linked=sometimes`,
      { headers: ownerHeaders },
    );
    assert.equal(invalidLinkedFilter.status, 400);

    const noteSummary = await fetch(`${baseUrl}/api/notes/summary`, {
      headers: workspaceUserHeaders,
    });
    assert.equal(noteSummary.status, 200);
    assert.deepEqual((await noteSummary.json()).summary, {
      total: 2,
      pinned: 1,
      unlinked: 1,
      linked: 1,
    });

    const updateNote = await fetch(
      `${baseUrl}/api/notes/${noteForSearchBody.note._id}`,
      {
        method: "PATCH",
        headers: workspaceUserHeaders,
        body: JSON.stringify({
          content: "Architecture review updated",
          isPinned: false,
          leadId: null,
        }),
      },
    );
    assert.equal(updateNote.status, 200);
    const updatedNoteBody = await updateNote.json();
    assert.equal(updatedNoteBody.note.content, "Architecture review updated");
    assert.equal(updatedNoteBody.note.isPinned, false);
    assert.equal(updatedNoteBody.note.leadId, null);

    const userDeleteNote = await fetch(
      `${baseUrl}/api/notes/${unlinkedNoteBody.note._id}`,
      { method: "DELETE", headers: workspaceUserHeaders },
    );
    assert.equal(userDeleteNote.status, 403);
    const ownerDeleteNote = await fetch(
      `${baseUrl}/api/notes/${unlinkedNoteBody.note._id}`,
      { method: "DELETE", headers: ownerHeaders },
    );
    assert.equal(ownerDeleteNote.status, 200);
    const anonymousNotes = await fetch(`${baseUrl}/api/notes`);
    assert.equal(anonymousNotes.status, 401);

    const forgedNoteOwnership = await fetch(`${baseUrl}/api/notes`, {
      method: "POST",
      headers: workspaceUserHeaders,
      body: JSON.stringify({
        content: "Forged owner note",
        ownerId: otherOwnerBody.user._id,
      }),
    });
    assert.equal(forgedNoteOwnership.status, 400);

    const createTaskResponse = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: workspaceUserHeaders,
      body: JSON.stringify({
        title: "Call lead about proposal",
        description: "Confirm the next review date",
        dueDate: "2026-12-24",
        status: "Open",
        priority: "High",
        leadId: searchLeadOneBody.lead._id,
        contactId: ownerContactBody.contact._id,
      }),
    });
    assert.equal(createTaskResponse.status, 201);
    const createdTaskBody = await createTaskResponse.json();
    assert.equal(createdTaskBody.task.ownerId, registeredBody.user._id);
    assert.equal(createdTaskBody.task.createdBy, workspaceUserBody.user._id);
    assert.equal(createdTaskBody.task.dueDate.slice(0, 10), "2026-12-24");
    assert.equal(createdTaskBody.task.status, "Open");
    assert.equal(createdTaskBody.task.priority, "High");
    assert.equal(createdTaskBody.task.leadId, searchLeadOneBody.lead._id);
    assert.equal(createdTaskBody.task.contactId, ownerContactBody.contact._id);
    assert.equal(createdTaskBody.task.completedAt, null);

    const completeTaskResponse = await fetch(
      `${baseUrl}/api/tasks/${createdTaskBody.task._id}`,
      {
        method: "PATCH",
        headers: workspaceUserHeaders,
        body: JSON.stringify({ status: "Completed" }),
      },
    );
    assert.equal(completeTaskResponse.status, 200);
    const completedTaskBody = await completeTaskResponse.json();
    assert.ok(completedTaskBody.task.completedAt);

    const reopenTaskResponse = await fetch(
      `${baseUrl}/api/tasks/${createdTaskBody.task._id}`,
      {
        method: "PATCH",
        headers: workspaceUserHeaders,
        body: JSON.stringify({ status: "In Progress" }),
      },
    );
    assert.equal(reopenTaskResponse.status, 200);
    assert.equal((await reopenTaskResponse.json()).task.completedAt, null);

    const userDeleteTask = await fetch(
      `${baseUrl}/api/tasks/${createdTaskBody.task._id}`,
      { method: "DELETE", headers: workspaceUserHeaders },
    );
    assert.equal(userDeleteTask.status, 403);
    const ownerDeleteTask = await fetch(
      `${baseUrl}/api/tasks/${createdTaskBody.task._id}`,
      { method: "DELETE", headers: ownerHeaders },
    );
    assert.equal(ownerDeleteTask.status, 200);
    const invalidTaskReferenceFilter = await fetch(
      `${baseUrl}/api/tasks?leadId=not-an-id`,
      { headers: ownerHeaders },
    );
    assert.equal(invalidTaskReferenceFilter.status, 400);

    const invalidStage = await fetch(
      `${baseUrl}/api/leads?stage=NotAStage`,
      { headers: ownerHeaders },
    );
    assert.equal(invalidStage.status, 400);
    const invalidSort = await fetch(
      `${baseUrl}/api/leads?sortBy=ownerId`,
      { headers: ownerHeaders },
    );
    assert.equal(invalidSort.status, 400);
    const invalidPageSize = await fetch(
      `${baseUrl}/api/leads?limit=0`,
      { headers: ownerHeaders },
    );
    assert.equal(invalidPageSize.status, 400);

    const foreignAssignee = await canonicalLead({
      name: "Invalid Cross Tenant Assignee",
      assignedTo: foreignWorkspaceUserBody.user._id,
    });
    assert.equal(foreignAssignee.status, 404);
    const conflictingLeadFields = await canonicalLead({
      name: "Ambiguous Lead",
      stage: "New",
      status: "Won",
    });
    assert.equal(conflictingLeadFields.status, 400);

    const updateCanonicalLead = await fetch(
      `${baseUrl}/api/leads/${searchLeadOneBody.lead._id}`,
      {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({
          stage: "Won",
          estimatedValue: 1100,
          jobTitle: "Account Executive",
        }),
      },
    );
    assert.equal(updateCanonicalLead.status, 200);
    const updatedCanonicalLeadBody = await updateCanonicalLead.json();
    assert.equal(updatedCanonicalLeadBody.lead.stage, "Won");
    assert.equal(updatedCanonicalLeadBody.lead.estimatedValue, 1100);
    assert.equal(updatedCanonicalLeadBody.lead.jobTitle, "Account Executive");

    const csvExport = await fetch(
      `${baseUrl}/api/leads/export?q=needle&page=2&limit=1`,
      { headers: ownerHeaders },
    );
    assert.equal(csvExport.status, 200);
    assert.match(csvExport.headers.get("content-type"), /text\/csv/i);
    assert.match(
      csvExport.headers.get("content-disposition"),
      /attachment; filename="leads-/i,
    );
    const csvText = await csvExport.text();
    assert.match(csvText, /"Job Title","Stage"/);
    assert.match(csvText, /Needle Alpha/);
    assert.match(csvText, /Beta Opportunity/);
    assert.match(csvText, /"'=2\+2"/);

    const ownerPipelineReorder = await fetch(`${baseUrl}/api/leads/reorder`, {
      method: "PATCH",
      headers: ownerHeaders,
      body: JSON.stringify({
        updates: [
          { id: searchLeadOneBody.lead._id, status: "Proposal", order: 0 },
          { id: searchLeadTwoBody.lead._id, status: "Qualified", order: 0 },
        ],
      }),
    });
    assert.equal(ownerPipelineReorder.status, 200);
    const persistedOwnerMove = await fetch(
      `${baseUrl}/api/leads/${searchLeadOneBody.lead._id}`,
      { headers: ownerHeaders },
    );
    const persistedOwnerMoveBody = await persistedOwnerMove.json();
    assert.equal(persistedOwnerMoveBody.lead.stage, "Proposal");
    assert.equal(persistedOwnerMoveBody.lead.order, 0);

    const updatedLead = await fetch(
      `${baseUrl}/api/leads/${createdLeadBody.lead._id}`,
      {
        method: "PATCH",
        headers: workspaceUserHeaders,
        body: JSON.stringify({ name: "Updated Workspace Scoped Lead" }),
      },
    );
    assert.equal(updatedLead.status, 200);
    assert.equal(
      (await updatedLead.json()).lead.name,
      "Updated Workspace Scoped Lead",
    );
    const userPipelineReorder = await fetch(`${baseUrl}/api/leads/reorder`, {
      method: "PATCH",
      headers: workspaceUserHeaders,
      body: JSON.stringify({
        updates: [
          { id: createdLeadBody.lead._id, status: "Won", order: 1 },
        ],
      }),
    });
    assert.equal(userPipelineReorder.status, 200);
    const persistedUserMove = await fetch(
      `${baseUrl}/api/leads/${createdLeadBody.lead._id}`,
      { headers: ownerHeaders },
    );
    const persistedUserMoveBody = await persistedUserMove.json();
    assert.equal(persistedUserMoveBody.lead.stage, "Won");
    assert.equal(persistedUserMoveBody.lead.order, 1);
    const rangeEnd = new Date().toISOString().slice(0, 10);
    const rangeStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const filteredAnalytics = await fetch(
      `${baseUrl}/api/analytics/overview?startDate=${rangeStart}&endDate=${rangeEnd}`,
      { headers: ownerHeaders },
    );
    assert.equal(filteredAnalytics.status, 200);
    const filteredAnalyticsBody = await filteredAnalytics.json();
    assert.ok(filteredAnalyticsBody.stats.totalLeads >= 1);
    assert.ok(filteredAnalyticsBody.stats.wonDeals >= 1);
    assert.equal(filteredAnalyticsBody.charts.pipelineEngagement.length, 5);
    assert.ok(filteredAnalyticsBody.topOpenDeals.length <= 5);
    assert.ok(Array.isArray(filteredAnalyticsBody.recentActivity));
    const invalidAnalyticsDate = await fetch(
      `${baseUrl}/api/analytics/overview?startDate=2026-02-31&endDate=${rangeEnd}`,
      { headers: ownerHeaders },
    );
    assert.equal(invalidAnalyticsDate.status, 400);
    const reversedAnalyticsRange = await fetch(
      `${baseUrl}/api/analytics/overview?startDate=2099-01-01&endDate=2098-12-31`,
      { headers: ownerHeaders },
    );
    assert.equal(reversedAnalyticsRange.status, 400);

    const unauthenticatedReorder = await fetch(
      `${baseUrl}/api/leads/reorder`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          updates: [
            { id: createdLeadBody.lead._id, status: "Lost", order: 0 },
          ],
        }),
      },
    );
    assert.equal(unauthenticatedReorder.status, 401);

    const forbiddenLeadDelete = await fetch(
      `${baseUrl}/api/leads/${createdLeadBody.lead._id}`,
      {
        method: "DELETE",
        headers: workspaceUserHeaders,
      },
    );
    assert.equal(forbiddenLeadDelete.status, 403);

    const foreignLead = await fetch(`${baseUrl}/api/leads`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${otherOwnerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: "Foreign Workspace Lead" }),
    });
    assert.equal(foreignLead.status, 201);
    const foreignLeadBody = await foreignLead.json();
    const crossTenantLeadSummary = await fetch(
      `${baseUrl}/api/ai/lead-summary`,
      {
        method: "POST",
        headers: workspaceUserHeaders,
        body: JSON.stringify({ leadId: foreignLeadBody.lead._id }),
      },
    );
    assert.equal(crossTenantLeadSummary.status, 404);
    const crossTenantEmailDraft = await fetch(
      `${baseUrl}/api/ai/generate-email`,
      {
        method: "POST",
        headers: workspaceUserHeaders,
        body: JSON.stringify({
          leadId: foreignLeadBody.lead._id,
          purpose: "Follow-up",
          tone: "Friendly",
        }),
      },
    );
    assert.equal(crossTenantEmailDraft.status, 404);
    const otherOwnerAnalytics = await fetch(
      `${baseUrl}/api/analytics/overview`,
      { headers: { authorization: `Bearer ${otherOwnerToken}` } },
    );
    assert.equal(otherOwnerAnalytics.status, 200);
    assert.equal(
      (await otherOwnerAnalytics.json()).stats.totalLeads,
      1,
    );
    const crossTenantRead = await fetch(
      `${baseUrl}/api/leads/${foreignLeadBody.lead._id}`,
      { headers: workspaceUserHeaders },
    );
    assert.equal(crossTenantRead.status, 404);
    const crossTenantLeadTask = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: workspaceUserHeaders,
      body: JSON.stringify({
        title: "Cross-workspace lead task",
        leadId: foreignLeadBody.lead._id,
      }),
    });
    assert.equal(crossTenantLeadTask.status, 404);
    const crossTenantContactTask = await fetch(`${baseUrl}/api/tasks`, {
      method: "POST",
      headers: workspaceUserHeaders,
      body: JSON.stringify({
        title: "Cross-workspace contact task",
        contactId: foreignContactBody.contact._id,
      }),
    });
    assert.equal(crossTenantContactTask.status, 404);
    const foreignNoteResponse = await fetch(`${baseUrl}/api/notes`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${otherOwnerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        content: "Foreign workspace note",
        leadId: foreignLeadBody.lead._id,
      }),
    });
    assert.equal(foreignNoteResponse.status, 201);
    const foreignNoteBody = await foreignNoteResponse.json();
    const crossTenantNoteRead = await fetch(
      `${baseUrl}/api/notes/${foreignNoteBody.note._id}`,
      { headers: workspaceUserHeaders },
    );
    assert.equal(crossTenantNoteRead.status, 404);
    const crossTenantNoteUpdate = await fetch(
      `${baseUrl}/api/notes/${foreignNoteBody.note._id}`,
      {
        method: "PATCH",
        headers: workspaceUserHeaders,
        body: JSON.stringify({ content: "Unauthorized note update" }),
      },
    );
    assert.equal(crossTenantNoteUpdate.status, 404);
    const crossTenantNoteDelete = await fetch(
      `${baseUrl}/api/notes/${foreignNoteBody.note._id}`,
      { method: "DELETE", headers: ownerHeaders },
    );
    assert.equal(crossTenantNoteDelete.status, 404);
    const invalidForeignLeadReference = await fetch(`${baseUrl}/api/notes`, {
      method: "POST",
      headers: workspaceUserHeaders,
      body: JSON.stringify({
        content: "Try linking across workspaces",
        leadId: foreignLeadBody.lead._id,
      }),
    });
    assert.equal(invalidForeignLeadReference.status, 404);
    const crossTenantReorder = await fetch(`${baseUrl}/api/leads/reorder`, {
      method: "PATCH",
      headers: workspaceUserHeaders,
      body: JSON.stringify({
        updates: [
          { id: foreignLeadBody.lead._id, status: "Lost", order: 0 },
        ],
      }),
    });
    assert.equal(crossTenantReorder.status, 404);
    const foreignLeadAfterRejectedMove = await fetch(
      `${baseUrl}/api/leads/${foreignLeadBody.lead._id}`,
      { headers: { authorization: `Bearer ${otherOwnerToken}` } },
    );
    assert.equal(
      (await foreignLeadAfterRejectedMove.json()).lead.stage,
      "New",
    );
    const forbiddenBulkDelete = await fetch(
      `${baseUrl}/api/leads/bulk-delete`,
      {
        method: "POST",
        headers: workspaceUserHeaders,
        body: JSON.stringify({ ids: [searchLeadOneBody.lead._id] }),
      },
    );
    assert.equal(forbiddenBulkDelete.status, 403);
    const duplicateBulkIds = await fetch(
      `${baseUrl}/api/leads/bulk-delete`,
      {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          ids: [searchLeadOneBody.lead._id, searchLeadOneBody.lead._id],
        }),
      },
    );
    assert.equal(duplicateBulkIds.status, 400);

    const linkedNote = await fetch(`${baseUrl}/api/notes`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({
        content: "Keep this lead while its note exists",
        leadId: searchLeadOneBody.lead._id,
      }),
    });
    assert.equal(linkedNote.status, 201);
    const linkedNoteBody = await linkedNote.json();
    const bulkDeleteLinkedLead = await fetch(
      `${baseUrl}/api/leads/bulk-delete`,
      {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({ ids: [searchLeadOneBody.lead._id] }),
      },
    );
    assert.equal(bulkDeleteLinkedLead.status, 409);
    const removeLinkedNote = await fetch(
      `${baseUrl}/api/notes/${linkedNoteBody.note._id}`,
      { method: "DELETE", headers: ownerHeaders },
    );
    assert.equal(removeLinkedNote.status, 200);

    const mixedTenantBulkDelete = await fetch(
      `${baseUrl}/api/leads/bulk-delete`,
      {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          ids: [searchLeadOneBody.lead._id, foreignLeadBody.lead._id],
        }),
      },
    );
    assert.equal(mixedTenantBulkDelete.status, 404);
    const leadSurvivesRejectedBatch = await fetch(
      `${baseUrl}/api/leads/${searchLeadOneBody.lead._id}`,
      { headers: ownerHeaders },
    );
    assert.equal(leadSurvivesRejectedBatch.status, 200);

    const bulkDelete = await fetch(`${baseUrl}/api/leads/bulk-delete`, {
      method: "POST",
      headers: ownerHeaders,
      body: JSON.stringify({
        ids: [
          searchLeadOneBody.lead._id,
          searchLeadTwoBody.lead._id,
        ],
      }),
    });
    assert.equal(bulkDelete.status, 200);
    assert.equal((await bulkDelete.json()).deletedCount, 2);

    const forgedTenantCreate = await fetch(`${baseUrl}/api/leads`, {
      method: "POST",
      headers: workspaceUserHeaders,
      body: JSON.stringify({
        name: "Forged Tenant Lead",
        ownerId: otherOwnerBody.user._id,
      }),
    });
    assert.equal(forgedTenantCreate.status, 400);
    const ownerLeadDelete = await fetch(
      `${baseUrl}/api/leads/${createdLeadBody.lead._id}`,
      {
        method: "DELETE",
        headers: ownerHeaders,
      },
    );
    assert.equal(ownerLeadDelete.status, 200);

    const storedRegistrationToken = await RefreshToken.findOne({
      userId: user._id,
    }).select("+tokenHash");
    const registrationRefreshToken = registrationCookie.split("=", 2)[1];
    assert.equal(
      storedRegistrationToken.tokenHash,
      createHash("sha256").update(registrationRefreshToken).digest("hex"),
    );
    assert.notEqual(storedRegistrationToken.tokenHash, registrationRefreshToken);

    const duplicateRegistration = await send("/register", {
      method: "POST",
      body: credentials,
    });
    assert.equal(duplicateRegistration.status, 403);

    const wrongPassword = await send("/login", {
      method: "POST",
      body: { email: credentials.email, password: "Wrongpassword123" },
    });
    assert.equal(wrongPassword.status, 401);

    const login = await send("/login", {
      method: "POST",
      body: { email: credentials.email, password: credentials.password },
    });
    assert.equal(login.status, 200);
    const loginBody = await login.json();
    const loginCookie = cookieFrom(login);
    const loginAccessToken = accessTokenFrom(loginBody);
    const loginRefreshToken = loginCookie.split("=", 2)[1];
    const loginRefreshHash = createHash("sha256")
      .update(loginRefreshToken)
      .digest("hex");
    const loginSession = await RefreshToken.findOne({
      tokenHash: loginRefreshHash,
    });

    const currentUser = await send("/me", { token: loginAccessToken });
    assert.equal(currentUser.status, 200);
    assert.equal((await currentUser.json()).user.email, credentials.email);

    const crossOriginRefresh = await send("/refresh", {
      method: "POST",
      cookie: loginCookie,
      requestOrigin: "https://untrusted.example",
    });
    assert.equal(crossOriginRefresh.status, 403);

    const refresh = await send("/refresh", {
      method: "POST",
      cookie: loginCookie,
    });
    assert.equal(refresh.status, 200);
    const refreshBody = await refresh.json();
    const rotatedCookie = cookieFrom(refresh);
    const rotatedAccessToken = accessTokenFrom(refreshBody);
    assert.equal(refreshBody.user.email, credentials.email);
    assert.equal("password" in refreshBody.user, false);
    assert.equal(rotatedCookie === loginCookie, false);
    const rotatedToken = rotatedCookie.split("=", 2)[1];
    const rotatedSession = await RefreshToken.findOne({
      tokenHash: createHash("sha256").update(rotatedToken).digest("hex"),
    });
    assert.equal(
      rotatedSession.familyExpiresAt.getTime(),
      loginSession.familyExpiresAt.getTime(),
    );
    assert.ok(rotatedSession.expiresAt <= rotatedSession.familyExpiresAt);

    const replay = await send("/refresh", {
      method: "POST",
      cookie: loginCookie,
    });
    assert.equal(replay.status, 401);
    const activeFamilyTokens = await RefreshToken.countDocuments({
      familyId: loginSession.familyId,
      revokedAt: null,
    });
    assert.equal(activeFamilyTokens, 0);
    const revokedAccess = await send("/me", { token: rotatedAccessToken });
    assert.equal(revokedAccess.status, 401);

    const secondLogin = await send("/login", {
      method: "POST",
      body: { email: credentials.email, password: credentials.password },
    });
    assert.equal(secondLogin.status, 200);
    const secondLoginBody = await secondLogin.json();
    const secondLoginCookie = cookieFrom(secondLogin);
    const secondAccessToken = accessTokenFrom(secondLoginBody);

    const logout = await send("/logout", {
      method: "POST",
      cookie: secondLoginCookie,
    });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie"), /ttp_crm_refresh=;/);
    const refreshAfterLogout = await send("/refresh", {
      method: "POST",
      cookie: secondLoginCookie,
    });
    assert.equal(refreshAfterLogout.status, 401);
    const accessAfterLogout = await send("/me", { token: secondAccessToken });
    assert.equal(accessAfterLogout.status, 401);

    const concurrentLogin = await send("/login", {
      method: "POST",
      body: { email: credentials.email, password: credentials.password },
    });
    const concurrentCookie = cookieFrom(concurrentLogin);
    const concurrentRefreshes = await Promise.all([
      send("/refresh", { method: "POST", cookie: concurrentCookie }),
      send("/refresh", { method: "POST", cookie: concurrentCookie }),
    ]);
    assert.deepEqual(
      concurrentRefreshes.map((response) => response.status).sort(),
      [200, 401],
    );
    const concurrentAccessToken = accessTokenFrom(
      await concurrentRefreshes.find((response) => response.status === 200).json(),
    );
    assert.equal(
      (await send("/me", { token: concurrentAccessToken })).status,
      401,
    );

    const thirdLogin = await send("/login", {
      method: "POST",
      body: { email: credentials.email, password: credentials.password },
    });
    assert.equal(thirdLogin.status, 200);
    const thirdLoginBody = await thirdLogin.json();
    const logoutAll = await send("/logout-all", {
      method: "POST",
      cookie: cookieFrom(thirdLogin),
      token: accessTokenFrom(thirdLoginBody),
    });
    assert.equal(logoutAll.status, 200);
    const accessAfterLogoutAll = await send("/me", {
      token: accessTokenFrom(thirdLoginBody),
    });
    assert.equal(accessAfterLogoutAll.status, 401);

    await User.updateOne({ _id: user._id }, { $set: { isActive: false } });
    const inactiveWorkspaceAccess = await fetch(`${baseUrl}/api/leads`, {
      headers: workspaceUserHeaders,
    });
    assert.equal(inactiveWorkspaceAccess.status, 403);
  },
);
