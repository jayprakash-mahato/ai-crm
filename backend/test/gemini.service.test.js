import assert from "node:assert/strict";
import test from "node:test";
import {
  compileResponseSchema,
  mapGeminiProviderError,
  parseAndValidateResponse,
} from "../services/gemini.service.js";

const responseSchema = {
  type: "object",
  properties: {
    summary: { type: "string", maxLength: 100 },
    score: { type: "integer", minimum: 0, maximum: 10 },
  },
  required: ["summary", "score"],
  additionalProperties: false,
};

test("response JSON is validated against the provided schema", () => {
  const validate = compileResponseSchema(responseSchema);
  assert.deepEqual(
    parseAndValidateResponse('{"summary":"Qualified lead","score":7}', validate),
    { summary: "Qualified lead", score: 7 },
  );
  assert.throws(
    () => parseAndValidateResponse('{"summary":"Qualified lead","score":11}', validate),
    { statusCode: 502 },
  );
});

test("invalid schemas and malformed model JSON fail explicitly", () => {
  assert.throws(
    () =>
      compileResponseSchema({
        type: "object",
        $ref: "https://example.invalid/schema.json",
      }),
    { statusCode: 400 },
  );

  const validate = compileResponseSchema(responseSchema);
  assert.throws(
    () => parseAndValidateResponse("{not-json", validate),
    { statusCode: 502 },
  );
  assert.throws(
    () => parseAndValidateResponse("", validate),
    { statusCode: 502 },
  );
});

test("Gemini request failures map to safe HTTP errors", () => {
  assert.equal(
    mapGeminiProviderError({ name: "RequestTimeoutError" }).statusCode,
    504,
  );
  assert.equal(
    mapGeminiProviderError({ status: 429 }).statusCode,
    503,
  );
  assert.equal(
    mapGeminiProviderError({ status: 500 }).statusCode,
    502,
  );
});
