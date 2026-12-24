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

    const protectedRoute = await fetch(`${baseUrl}/api/contacts`);
    assert.equal(protectedRoute.status, 401);
    assert.equal((await protectedRoute.json()).success, false);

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
