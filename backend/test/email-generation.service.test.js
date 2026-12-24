import assert from "node:assert/strict";
import test from "node:test";
import { compileResponseSchema } from "../services/gemini.service.js";
import {
  EMAIL_DRAFT_SCHEMA,
  EMAIL_PURPOSES,
  EMAIL_TONES,
  generateLeadEmail,
} from "../services/email-generation.service.js";

test("email draft schema requires a bounded subject and body", () => {
  const validate = compileResponseSchema(EMAIL_DRAFT_SCHEMA);
  const validDraft = {
    subject: "Following up",
    body: "Would you be open to sharing your current priorities?",
  };

  assert.equal(validate(validDraft), true);
  assert.equal(validate({ subject: "Following up" }), false);
  assert.equal(validate({ ...validDraft, unexpected: true }), false);
  assert.equal(validate({ ...validDraft, body: " ".repeat(4001) }), false);
});

test("email generation rejects unsupported purpose and tone before data access", async () => {
  assert.ok(EMAIL_PURPOSES.includes("First introduction"));
  assert.ok(EMAIL_PURPOSES.includes("Re-engagement"));
  assert.deepEqual(EMAIL_TONES, [
    "Professional",
    "Friendly",
    "Persuasive",
    "Formal",
  ]);

  await assert.rejects(
    generateLeadEmail({
      ownerId: "0123456789abcdef01234567",
      leadId: "0123456789abcdef01234567",
      purpose: "Sales pitch",
      tone: "Friendly",
    }),
    { statusCode: 400 },
  );
  await assert.rejects(
    generateLeadEmail({
      ownerId: "0123456789abcdef01234567",
      leadId: "0123456789abcdef01234567",
      purpose: "Follow-up",
      tone: "Casual",
    }),
    { statusCode: 400 },
  );
});
