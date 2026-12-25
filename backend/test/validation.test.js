import assert from "node:assert/strict";
import test from "node:test";
import { leadController } from "../controllers/resource.controllers.js";
import {
  validateLeadReorderBody,
  validateLoginBody,
  validateRegisterBody,
} from "../middleware/validation.middleware.js";
import mongoose from "mongoose";

const runMiddleware = (middleware, req) =>
  new Promise((resolve) => middleware(req, {}, resolve));

test("resource request validation rejects protected and invalid fields", async () => {
  const protectedFieldError = await runMiddleware(leadController.validateCreate, {
    body: {
      name: "Lead name",
      ownerId: new mongoose.Types.ObjectId().toString(),
    },
  });
  assert.equal(protectedFieldError.statusCode, 400);
  assert.ok(
    protectedFieldError.details.some((error) => error.field === "ownerId"),
  );

  const invalidEnumError = await runMiddleware(leadController.validateCreate, {
    body: { name: "Lead name", status: "Not a stage" },
  });
  assert.ok(
    invalidEnumError.details.some((error) => error.field === "status"),
  );

  const validBodyError = await runMiddleware(leadController.validateCreate, {
    body: { name: "Lead name", tags: ["warm"], isFavorite: false },
  });
  assert.equal(validBodyError, undefined);
});

test("lead reorder validation rejects duplicate ids and invalid ordering", async () => {
  const id = new mongoose.Types.ObjectId().toString();
  const duplicateIdsError = await runMiddleware(validateLeadReorderBody, {
    body: {
      updates: [
        { id, status: "New", order: 0 },
        { id, status: "Won", order: 1 },
      ],
    },
  });
  assert.equal(duplicateIdsError.statusCode, 400);
  assert.ok(
    duplicateIdsError.details.some((error) => error.field === "updates"),
  );

  const validError = await runMiddleware(validateLeadReorderBody, {
    body: { updates: [{ id, status: "Qualified", order: 1 }] },
  });
  assert.equal(validError, undefined);
});

test("new passwords require 12 characters while existing shorter passwords can log in", async () => {
  const credentials = {
    name: "Test User",
    email: "test@example.com",
    password: "Abc123",
  };
  const registrationError = await runMiddleware(validateRegisterBody, {
    body: credentials,
  });
  assert.equal(registrationError.statusCode, 400);
  assert.ok(
    registrationError.details.some(
      (error) => error.field === "password" && error.message.includes("12"),
    ),
  );

  const loginError = await runMiddleware(validateLoginBody, {
    body: { email: credentials.email, password: credentials.password },
  });
  assert.equal(loginError, undefined);
});
