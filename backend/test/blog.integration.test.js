import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import app from "../app.js";
import { env } from "../config/env.js";
import { BlogCategory } from "../models/BlogCategory.js";
import { BlogPost } from "../models/BlogPost.js";
import { BlogTag } from "../models/BlogTag.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { User } from "../models/User.js";
import { publishDueScheduledBlogPosts } from "../services/blog-scheduler.service.js";

const configuredTestUri = process.env.TEST_MONGO_URI;
let blogTestUri;
if (configuredTestUri) {
  const uri = new URL(configuredTestUri);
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
  uri.pathname = `/${databaseName.replace(/_test$/, "_blogs_test")}`;
  blogTestUri = uri.toString();
}

test(
  "blog API scopes employee posts and enforces review and publishing permissions",
  {
    skip:
      !blogTestUri &&
      "Set TEST_MONGO_URI to run MongoDB blog API integration tests",
  },
  async (t) => {
    await mongoose.connect(blogTestUri);
    await mongoose.connection.dropDatabase();
    await Promise.all([
      User.init(),
      BlogCategory.init(),
      BlogTag.init(),
      BlogPost.init(),
      RefreshToken.init(),
    ]);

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

    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
    const origin = new URL(env.clientUrl).origin;
    const request = (path, { method = "GET", body, token } = {}) => {
      const headers = { origin };
      if (token) headers.authorization = `Bearer ${token}`;
      if (body !== undefined) headers["content-type"] = "application/json";
      return fetch(`${baseUrl}${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    };
    const password = "Asecurepassword123";
    const admin = await User.create({
      name: "Blog Admin",
      email: `blog-admin-${Date.now()}@example.com`,
      password,
    });
    const employee = await User.create({
      name: "Blog Employee",
      email: `blog-employee-${Date.now()}@example.com`,
      password,
      role: "user",
      ownerId: admin._id,
    });
    const otherEmployee = await User.create({
      name: "Other Employee",
      email: `blog-other-${Date.now()}@example.com`,
      password,
      role: "user",
      ownerId: admin._id,
    });
    const otherAdmin = await User.create({
      name: "Other Workspace Admin",
      email: `blog-other-admin-${Date.now()}@example.com`,
      password,
    });
    const category = await BlogCategory.create({
      ownerId: admin._id,
      name: "Internal News",
    });
    const foreignCategory = await BlogCategory.create({
      ownerId: otherAdmin._id,
      name: "Foreign Category",
    });
    const tag = await BlogTag.create({
      ownerId: admin._id,
      name: "CRM",
    });
    const foreignTag = await BlogTag.create({
      ownerId: otherAdmin._id,
      name: "Foreign Tag",
    });

    const login = async (email) => {
      const response = await request("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      assert.equal(response.status, 200);
      return (await response.json()).token;
    };
    const adminToken = await login(admin.email);
    const employeeToken = await login(employee.email);
    const otherEmployeeToken = await login(otherEmployee.email);

    const noAuth = await request("/blogs");
    assert.equal(noAuth.status, 401);
    const employeeCategories = await request("/blogs/categories", {
      token: employeeToken,
    });
    assert.equal(employeeCategories.status, 200);
    const employeeTags = await request("/blogs/tags", {
      token: employeeToken,
    });
    assert.equal(employeeTags.status, 200);
    const employeeCannotCreateCategory = await request("/blogs/categories", {
      method: "POST",
      token: employeeToken,
      body: { name: "Employee category" },
    });
    assert.equal(employeeCannotCreateCategory.status, 403);
    const createdCategory = await request("/blogs/categories", {
      method: "POST",
      token: adminToken,
      body: { name: "Team Updates" },
    });
    assert.equal(createdCategory.status, 201);
    const categoryRecord = (await createdCategory.json()).category;
    assert.equal(categoryRecord.name, "Team Updates");
    const duplicateCategoryName = await request("/blogs/categories", {
      method: "POST",
      token: adminToken,
      body: { name: "TEAM UPDATES", slug: "team-updates-copy" },
    });
    assert.equal(duplicateCategoryName.status, 409);
    const duplicateCategorySlug = await request("/blogs/categories", {
      method: "POST",
      token: adminToken,
      body: { name: "Different Category", slug: "team-updates" },
    });
    assert.equal(duplicateCategorySlug.status, 409);
    const duplicateCategoryUpdate = await request(
      `/blogs/categories/${categoryRecord._id}`,
      {
        method: "PATCH",
        token: adminToken,
        body: { name: "Internal News", slug: "unique-update-slug" },
      },
    );
    assert.equal(duplicateCategoryUpdate.status, 409);
    const duplicateCategorySlugUpdate = await request(
      `/blogs/categories/${categoryRecord._id}`,
      {
        method: "PATCH",
        token: adminToken,
        body: { name: "Another Category", slug: "internal-news" },
      },
    );
    assert.equal(duplicateCategorySlugUpdate.status, 409);
    const updatedCategory = await request(
      `/blogs/categories/${categoryRecord._id}`,
      {
        method: "PATCH",
        token: adminToken,
        body: {
          name: "Product Updates",
          slug: "product-updates",
          description: "Internal product changes",
        },
      },
    );
    assert.equal(updatedCategory.status, 200);
    assert.equal(
      (await updatedCategory.json()).category.name,
      "Product Updates",
    );
    const employeeCannotEditCategory = await request(
      `/blogs/categories/${categoryRecord._id}`,
      {
        method: "PATCH",
        token: employeeToken,
        body: { name: "Employee category edit" },
      },
    );
    assert.equal(employeeCannotEditCategory.status, 403);
    const employeeCannotDeleteCategory = await request(
      `/blogs/categories/${categoryRecord._id}`,
      { method: "DELETE", token: employeeToken },
    );
    assert.equal(employeeCannotDeleteCategory.status, 403);
    const createdTag = await request("/blogs/tags", {
      method: "POST",
      token: adminToken,
      body: { name: "Internal" },
    });
    assert.equal(createdTag.status, 201);
    const tagRecord = (await createdTag.json()).tag;
    const duplicateTagName = await request("/blogs/tags", {
      method: "POST",
      token: adminToken,
      body: { name: "internal", slug: "internal-copy" },
    });
    assert.equal(duplicateTagName.status, 409);
    const duplicateTagSlug = await request("/blogs/tags", {
      method: "POST",
      token: adminToken,
      body: { name: "Different Tag", slug: "internal" },
    });
    assert.equal(duplicateTagSlug.status, 409);
    const duplicateTagUpdate = await request(`/blogs/tags/${tagRecord._id}`, {
      method: "PATCH",
      token: adminToken,
      body: { name: "CRM", slug: "unique-update-slug" },
    });
    assert.equal(duplicateTagUpdate.status, 409);
    const duplicateTagSlugUpdate = await request(`/blogs/tags/${tagRecord._id}`, {
      method: "PATCH",
      token: adminToken,
      body: { name: "Another Tag", slug: "crm" },
    });
    assert.equal(duplicateTagSlugUpdate.status, 409);
    const updatedTag = await request(`/blogs/tags/${tagRecord._id}`, {
      method: "PATCH",
      token: adminToken,
      body: {
        name: "Company Internal",
        slug: "company-internal",
        description: "Internal-only updates",
      },
    });
    assert.equal(updatedTag.status, 200);
    assert.equal((await updatedTag.json()).tag.name, "Company Internal");
    const employeeCannotEditTag = await request(`/blogs/tags/${tagRecord._id}`, {
      method: "PATCH",
      token: employeeToken,
      body: { name: "Employee tag edit" },
    });
    assert.equal(employeeCannotEditTag.status, 403);
    const employeeCannotCreateTag = await request("/blogs/tags", {
      method: "POST",
      token: employeeToken,
      body: { name: "Employee tag" },
    });
    assert.equal(employeeCannotCreateTag.status, 403);
    const employeeCannotDeleteTag = await request(`/blogs/tags/${tagRecord._id}`, {
      method: "DELETE",
      token: employeeToken,
    });
    assert.equal(employeeCannotDeleteTag.status, 403);

    const content = {
      title: "Admin authored post",
      slug: "admin-authored-post",
      description: "Internal description",
      content:
        "<h2>Internal update</h2><p><strong>Admin-only</strong> content for the CRM.</p>",
      category: category._id.toString(),
      tags: [tag._id.toString()],
    };
    const adminCreated = await request("/blogs", {
      method: "POST",
      token: adminToken,
      body: { ...content, author: employee._id.toString() },
    });
    assert.equal(adminCreated.status, 400);

    const createdAdminPostResponse = await request("/blogs", {
      method: "POST",
      token: adminToken,
      body: content,
    });
    assert.equal(createdAdminPostResponse.status, 201);
    const adminPost = (await createdAdminPostResponse.json()).post;
    assert.equal(adminPost.author._id, admin._id.toString());
    assert.equal(adminPost.content, content.content);

    const employeePostResponse = await request("/blogs", {
      method: "POST",
      token: employeeToken,
      body: {
        ...content,
        title: "Employee post",
        slug: "employee-post",
      },
    });
    assert.equal(employeePostResponse.status, 201);
    const employeePost = (await employeePostResponse.json()).post;
    assert.equal(employeePost.author._id, employee._id.toString());

    const usedCategorySearch = await request(
      "/blogs/categories?q=internal&usage=used",
      { token: adminToken },
    );
    const usedCategories = await usedCategorySearch.json();
    assert.equal(usedCategories.total, 1);
    assert.equal(usedCategories.categories[0].postCount, 2);
    const unusedCategorySearch = await request(
      "/blogs/categories?q=product&usage=unused",
      { token: adminToken },
    );
    const unusedCategories = await unusedCategorySearch.json();
    assert.equal(unusedCategories.total, 1);
    assert.equal(unusedCategories.categories[0].postCount, 0);
    const usedTagSearch = await request("/blogs/tags?q=crm&usage=used", {
      token: adminToken,
    });
    const usedTags = await usedTagSearch.json();
    assert.equal(usedTags.total, 1);
    assert.equal(usedTags.tags[0].postCount, 2);
    const unusedTagSearch = await request(
      "/blogs/tags?q=company&usage=unused",
      { token: adminToken },
    );
    const unusedTags = await unusedTagSearch.json();
    assert.equal(unusedTags.total, 1);
    assert.equal(unusedTags.tags[0].postCount, 0);

    const foreignReference = await request("/blogs", {
      method: "POST",
      token: employeeToken,
      body: { ...content, title: "Foreign category", category: foreignCategory._id },
    });
    assert.equal(foreignReference.status, 400);
    const foreignTagReference = await request("/blogs", {
      method: "POST",
      token: employeeToken,
      body: {
        ...content,
        title: "Foreign tag",
        slug: "foreign-tag",
        tags: [foreignTag._id.toString()],
      },
    });
    assert.equal(foreignTagReference.status, 400);

    const duplicateSlug = await request("/blogs", {
      method: "POST",
      token: adminToken,
      body: content,
    });
    assert.equal(duplicateSlug.status, 409);

    const adminList = await request("/blogs", { token: adminToken });
    assert.equal((await adminList.json()).total, 2);
    const categoryFilter = await request(
      `/blogs?category=${category._id.toString()}`,
      { token: adminToken },
    );
    assert.equal((await categoryFilter.json()).total, 2);
    const authorFilter = await request(
      `/blogs?author=${employee._id.toString()}&sortBy=title&sortOrder=asc`,
      { token: adminToken },
    );
    assert.equal((await authorFilter.json()).total, 1);
    const employeeList = await request("/blogs", { token: employeeToken });
    const employeeListBody = await employeeList.json();
    assert.equal(employeeListBody.total, 1);
    assert.equal(employeeListBody.posts[0]._id, employeePost._id);
    const employeeAnalytics = await request(
      `/blogs/analytics?author=${admin._id.toString()}`,
      { token: employeeToken },
    );
    const employeeAnalyticsBody = await employeeAnalytics.json();
    assert.equal(employeeAnalyticsBody.total, 1);
    assert.equal(employeeAnalyticsBody.statusCounts.Draft, 1);
    assert.equal(
      employeeAnalyticsBody.createdOverTime.reduce(
        (sum, item) => sum + item.count,
        0,
      ),
      1,
    );
    assert.deepEqual(
      employeeAnalyticsBody.authors.map((author) => author._id),
      [employee._id.toString()],
    );
    assert.equal(employeeAnalyticsBody.authors[0].count, 1);
    assert.equal(employeeAnalyticsBody.categories[0].count, 1);
    assert.equal(employeeAnalyticsBody.recent.length, 1);
    assert.equal(employeeAnalyticsBody.recent[0].title, "Employee post");

    const adminAnalytics = await request("/blogs/analytics", {
      token: adminToken,
    });
    const adminAnalyticsBody = await adminAnalytics.json();
    assert.equal(adminAnalyticsBody.total, 2);
    assert.equal(adminAnalyticsBody.statusCounts.Draft, 2);
    assert.equal(
      adminAnalyticsBody.createdOverTime.reduce(
        (sum, item) => sum + item.count,
        0,
      ),
      2,
    );
    assert.deepEqual(
      adminAnalyticsBody.authors.map((author) => author.count).sort(),
      [1, 1],
    );
    assert.equal(adminAnalyticsBody.categories[0].count, 2);
    assert.equal(adminAnalyticsBody.recent.length, 2);

    const employeeCannotReadOtherPost = await request(
      `/blogs/${adminPost._id}`,
      { token: employeeToken },
    );
    assert.equal(employeeCannotReadOtherPost.status, 404);
    const employeeCannotEditOtherPost = await request(
      `/blogs/${adminPost._id}`,
      {
        method: "PATCH",
        token: employeeToken,
        body: { title: "Hijacked title" },
      },
    );
    assert.equal(employeeCannotEditOtherPost.status, 404);

    const massAssignment = await request(`/blogs/${employeePost._id}`, {
      method: "PATCH",
      token: employeeToken,
      body: { title: "Edited employee post", ownerId: otherAdmin._id },
    });
    assert.equal(massAssignment.status, 400);
    const ownEdit = await request(`/blogs/${employeePost._id}`, {
      method: "PATCH",
      token: employeeToken,
      body: {
        title: "Edited employee post",
        content:
          '<p><em>Revised</em> rich content.</p><figure data-blog-image="true"><img src="https://example.com/image.jpg" alt="Team"><figcaption>Team photo</figcaption></figure>',
      },
    });
    assert.equal(ownEdit.status, 200);
    const savedEmployeePost = (await ownEdit.json()).post;
    assert.equal(savedEmployeePost.title, "Edited employee post");
    assert.match(savedEmployeePost.content, /<figcaption>Team photo<\/figcaption>/);
    const employeeDirectStatusChange = await request(
      `/blogs/${employeePost._id}`,
      {
        method: "PATCH",
        token: employeeToken,
        body: { status: "Approved" },
      },
    );
    assert.equal(employeeDirectStatusChange.status, 400);

    const employeeApprove = await request(
      `/blogs/${employeePost._id}/approve`,
      { method: "POST", token: employeeToken },
    );
    assert.equal(employeeApprove.status, 403);
    const employeeReject = await request(
      `/blogs/${employeePost._id}/reject`,
      {
        method: "POST",
        token: employeeToken,
        body: { reviewComment: "I approved my own post." },
      },
    );
    assert.equal(employeeReject.status, 403);
    const employeePublish = await request(
      `/blogs/${employeePost._id}/publish`,
      { method: "POST", token: employeeToken },
    );
    assert.equal(employeePublish.status, 403);

    const submit = await request(`/blogs/${employeePost._id}/submit`, {
      method: "POST",
      token: employeeToken,
    });
    assert.equal(submit.status, 200);
    const pendingPost = (await submit.json()).post;
    assert.equal(pendingPost.status, "Pending Review");
    assert.equal(
      pendingPost.statusHistory.at(-1).status,
      "Pending Review",
    );
    const adminCannotApproveDraft = await request(
      `/blogs/${adminPost._id}/approve`,
      { method: "POST", token: adminToken },
    );
    assert.equal(adminCannotApproveDraft.status, 409);

    const employeeCannotEditPending = await request(
      `/blogs/${employeePost._id}`,
      {
        method: "PATCH",
        token: employeeToken,
        body: { title: "Change during review" },
      },
    );
    assert.equal(employeeCannotEditPending.status, 409);

    const rejectWithoutComment = await request(
      `/blogs/${employeePost._id}/reject`,
      { method: "POST", token: adminToken, body: {} },
    );
    assert.equal(rejectWithoutComment.status, 400);
    const reject = await request(`/blogs/${employeePost._id}/reject`, {
      method: "POST",
      token: adminToken,
      body: { reviewComment: "Please add more detail." },
    });
    assert.equal(reject.status, 200);
    const rejectedPost = (await reject.json()).post;
    assert.equal(rejectedPost.status, "Rejected");
    assert.equal(rejectedPost.reviewComment, "Please add more detail.");
    assert.equal(rejectedPost.statusHistory.at(-1).status, "Rejected");
    assert.equal(
      rejectedPost.statusHistory.at(-1).comment,
      "Please add more detail.",
    );
    const employeeReadsReviewComment = await request(
      `/blogs/${employeePost._id}`,
      { token: employeeToken },
    );
    assert.equal(
      (await employeeReadsReviewComment.json()).post.reviewComment,
      "Please add more detail.",
    );

    const editRejected = await request(`/blogs/${employeePost._id}`, {
      method: "PATCH",
      token: employeeToken,
      body: { content: "Revised content after review." },
    });
    assert.equal(editRejected.status, 200);
    const revisedDraft = (await editRejected.json()).post;
    assert.equal(revisedDraft.status, "Draft");
    assert.equal(revisedDraft.reviewComment, "");
    assert.equal(revisedDraft.statusHistory.at(-1).status, "Draft");

    const resubmit = await request(`/blogs/${employeePost._id}/submit`, {
      method: "POST",
      token: employeeToken,
    });
    assert.equal(resubmit.status, 200);
    const approve = await request(`/blogs/${employeePost._id}/approve`, {
      method: "POST",
      token: adminToken,
    });
    assert.equal(approve.status, 200);
    const approvedPost = (await approve.json()).post;
    assert.equal(approvedPost.status, "Approved");
    assert.equal(approvedPost.statusHistory.at(-1).status, "Approved");

    const invalidSchedule = await request(
      `/blogs/${employeePost._id}/schedule`,
      {
        method: "POST",
        token: adminToken,
        body: { scheduledAt: new Date(Date.now() - 60_000).toISOString() },
      },
    );
    assert.equal(invalidSchedule.status, 400);
    const schedule = await request(`/blogs/${employeePost._id}/schedule`, {
      method: "POST",
      token: adminToken,
      body: { scheduledAt: new Date(Date.now() + 60_000).toISOString() },
    });
    assert.equal(schedule.status, 200);
    assert.equal((await schedule.json()).post.status, "Scheduled");
    const employeeCancelSchedule = await request(
      `/blogs/${employeePost._id}/cancel-schedule`,
      { method: "POST", token: employeeToken },
    );
    assert.equal(employeeCancelSchedule.status, 403);
    const cancelSchedule = await request(
      `/blogs/${employeePost._id}/cancel-schedule`,
      { method: "POST", token: adminToken },
    );
    assert.equal(cancelSchedule.status, 200);
    const canceledPost = (await cancelSchedule.json()).post;
    assert.equal(canceledPost.status, "Approved");
    assert.equal(
      canceledPost.statusHistory.at(-1).comment,
      "Scheduled publishing canceled by Admin.",
    );
    const reschedule = await request(`/blogs/${employeePost._id}/schedule`, {
      method: "POST",
      token: adminToken,
      body: { scheduledAt: new Date(Date.now() + 60_000).toISOString() },
    });
    assert.equal(reschedule.status, 200);
    const publishScheduled = await request(
      `/blogs/${employeePost._id}/publish`,
      { method: "POST", token: adminToken },
    );
    assert.equal(publishScheduled.status, 200);
    assert.equal((await publishScheduled.json()).post.status, "Published");
    const unpublish = await request(`/blogs/${employeePost._id}/unpublish`, {
      method: "POST",
      token: adminToken,
    });
    assert.equal(unpublish.status, 200);
    assert.equal((await unpublish.json()).post.status, "Approved");

    const employeeArchive = await request(
      `/blogs/${employeePost._id}/archive`,
      { method: "POST", token: employeeToken },
    );
    assert.equal(employeeArchive.status, 403);
    const otherEmployeeTokenCanNotGetEmployeePost = await request(
      `/blogs/${employeePost._id}`,
      { token: otherEmployeeToken },
    );
    assert.equal(otherEmployeeTokenCanNotGetEmployeePost.status, 404);
    const adminEditAnyPost = await request(`/blogs/${employeePost._id}`, {
      method: "PATCH",
      token: adminToken,
      body: {
        description: "Admin edited another author's post",
        content: "<h3>Admin edit</h3><p>Rich content is preserved.</p>",
      },
    });
    assert.equal(adminEditAnyPost.status, 200);
    assert.match(
      (await adminEditAnyPost.json()).post.content,
      /<h3>Admin edit<\/h3>/,
    );

    const archive = await request(`/blogs/${employeePost._id}/archive`, {
      method: "POST",
      token: adminToken,
    });
    assert.equal(archive.status, 200);
    assert.equal((await archive.json()).post.status, "Archived");
    const employeeRestore = await request(
      `/blogs/${employeePost._id}/restore`,
      { method: "POST", token: employeeToken },
    );
    assert.equal(employeeRestore.status, 403);
    const restore = await request(`/blogs/${employeePost._id}/restore`, {
      method: "POST",
      token: adminToken,
    });
    assert.equal(restore.status, 200);
    const restoredPost = (await restore.json()).post;
    assert.equal(restoredPost.status, "Draft");
    assert.equal(restoredPost.archivedAt, null);
    assert.equal(restoredPost.statusHistory.at(-1).status, "Draft");

    const categoryInUse = await request(
      `/blogs/categories/${category._id}`,
      { method: "DELETE", token: adminToken },
    );
    assert.equal(categoryInUse.status, 409);
    const tagInUse = await request(`/blogs/tags/${tag._id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(tagInUse.status, 409);
    const deleteUnusedCategory = await request(
      `/blogs/categories/${categoryRecord._id}`,
      { method: "DELETE", token: adminToken },
    );
    assert.equal(deleteUnusedCategory.status, 200);
    const deleteUnusedTag = await request(`/blogs/tags/${tagRecord._id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(deleteUnusedTag.status, 200);

    const adminDelete = await request(`/blogs/${adminPost._id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(adminDelete.status, 200);
    const employeeDeleteOwnPost = await request(
      `/blogs/${employeePost._id}`,
      { method: "DELETE", token: employeeToken },
    );
    assert.equal(employeeDeleteOwnPost.status, 200);

    const duePost = await BlogPost.create({
      ownerId: admin._id,
      createdBy: admin._id,
      updatedBy: admin._id,
      author: admin._id,
      title: "Due scheduled post",
      slug: "due-scheduled-post",
      content: "Scheduled internal CRM content.",
      category: category._id,
      status: "Scheduled",
      scheduledAt: new Date(Date.now() - 60_000),
    });
    const concurrentRuns = await Promise.all([
      publishDueScheduledBlogPosts(),
      publishDueScheduledBlogPosts(),
    ]);
    assert.equal(
      concurrentRuns.reduce((count, result) => count + result.published, 0),
      1,
    );
    const publishedByScheduler = await BlogPost.findById(duePost._id);
    assert.equal(publishedByScheduler.status, "Published");
    assert.equal(
      publishedByScheduler.statusHistory.filter(
        (entry) => entry.status === "Published",
      ).length,
      1,
    );
    assert.equal(
      (await publishDueScheduledBlogPosts()).published,
      0,
    );
  },
);
