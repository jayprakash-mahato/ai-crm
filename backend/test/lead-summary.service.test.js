import assert from "node:assert/strict";
import test from "node:test";
import { compileResponseSchema } from "../services/gemini.service.js";
import {
  createLeadSummaryContext,
  LEAD_SUMMARY_SCHEMA,
} from "../services/lead-summary.service.js";

test("lead summary schema enforces score, priority, and evidence list bounds", () => {
  const validate = compileResponseSchema(LEAD_SUMMARY_SCHEMA);
  const validSummary = {
    summary: "The lead is in the qualified stage.",
    riskScore: 0,
    suggestedPriority: "medium",
    nextBestAction: "Confirm the decision timeline.",
    riskFactors: [],
    positiveSignals: ["Qualified stage is recorded."],
  };

  assert.equal(validate(validSummary), true);
  assert.equal(validate({ ...validSummary, riskScore: 101 }), false);
  assert.equal(validate({ ...validSummary, riskScore: -1 }), false);
  assert.equal(validate({ ...validSummary, suggestedPriority: "urgent" }), false);
  assert.equal(validate({ ...validSummary, riskFactors: Array(7).fill("risk") }), false);
  assert.equal(validate({ ...validSummary, unsupported: true }), false);
});

test("missing lead information becomes explicit empty context", () => {
  const context = createLeadSummaryContext({
    lead: {},
    interactions: [],
    notes: [],
    tasks: [],
  });

  assert.equal(context.lead.name, null);
  assert.equal(context.lead.stage, null);
  assert.equal(context.lead.estimatedValue, null);
  assert.deepEqual(context.previousInteractions, []);
  assert.deepEqual(context.notes, []);
  assert.deepEqual(context.tasks, []);
});
