import assert from "node:assert/strict";
import test from "node:test";
import app from "../app.js";

test("HTTP routes use the standard success and error envelopes", async () => {
  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), {
      status: "ok",
      service: "TTP CRM API",
      success: true,
    });

    const invalidRegistration = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "",
        email: "not-an-email",
        password: "short",
        role: "owner",
      }),
    });
    const validationResponse = await invalidRegistration.json();
    assert.equal(invalidRegistration.status, 400);
    assert.equal(validationResponse.success, false);
    assert.equal(validationResponse.message, "Request validation failed");
    assert.ok(Array.isArray(validationResponse.errors));

    const disabledRegistration = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Public Sign-up Attempt",
        email: "public-signup@example.com",
        password: "Asecurepassword123",
      }),
    });
    assert.equal(disabledRegistration.status, 403);
    assert.equal(
      (await disabledRegistration.json()).message,
      "Public registration is disabled. Ask an administrator to provision your account.",
    );

    const protectedRoute = await fetch(`${baseUrl}/api/contacts`);
    assert.equal(protectedRoute.status, 401);
    assert.equal((await protectedRoute.json()).success, false);

    for (const [path, method] of [
      ["/api/admin/employees", "GET"],
      ["/api/admin/projects", "POST"],
      ["/api/admin/project-tasks", "POST"],
      ["/api/projects", "GET"],
      ["/api/project-tasks", "GET"],
      ["/api/blogs", "GET"],
      ["/api/blogs/analytics", "GET"],
      ["/api/blogs/categories", "GET"],
      ["/api/blogs/tags", "GET"],
    ]) {
      const response = await fetch(`${baseUrl}${path}`, { method });
      assert.equal(response.status, 401, `${method} ${path} must require authentication`);
      assert.equal((await response.json()).success, false);
    }

    const unauthenticatedAiRequest = await fetch(
      `${baseUrl}/api/ai/generate-structured`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          prompt: "Return an object",
          schema: { type: "object", properties: {} },
        }),
      },
    );
    assert.equal(unauthenticatedAiRequest.status, 401);
    assert.equal((await unauthenticatedAiRequest.json()).success, false);

    const unauthenticatedLeadSummary = await fetch(
      `${baseUrl}/api/ai/lead-summary`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: "0123456789abcdef01234567" }),
      },
    );
    assert.equal(unauthenticatedLeadSummary.status, 401);
    assert.equal((await unauthenticatedLeadSummary.json()).success, false);

    const unauthenticatedEmailDraft = await fetch(
      `${baseUrl}/api/ai/generate-email`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          leadId: "0123456789abcdef01234567",
          purpose: "Follow-up",
          tone: "Friendly",
        }),
      },
    );
    assert.equal(unauthenticatedEmailDraft.status, 401);
    assert.equal((await unauthenticatedEmailDraft.json()).success, false);

    const unauthenticatedSalesInsights = await fetch(
      `${baseUrl}/api/ai/sales-insights`,
      { method: "POST" },
    );
    assert.equal(unauthenticatedSalesInsights.status, 401);
    assert.equal((await unauthenticatedSalesInsights.json()).success, false);

    const missingRoute = await fetch(`${baseUrl}/api/not-a-route`);
    assert.equal(missingRoute.status, 404);
    assert.equal((await missingRoute.json()).success, false);

    const malformedJson = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    assert.equal(malformedJson.status, 400);
    assert.equal((await malformedJson.json()).message, "Invalid JSON request body");
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
