import assert from "node:assert/strict";
import test from "node:test";
import { csvCell } from "../controllers/lead-export.controller.js";

test("CSV cells neutralize formulas after leading whitespace and control characters", () => {
  assert.equal(csvCell("  =1+1"), "\"'  =1+1\"");
  assert.equal(csvCell("\t@SUM(A1)"), "\"'\t@SUM(A1)\"");
  assert.equal(csvCell("\n-1+2"), "\"'\n-1+2\"");
});

test("CSV cells retain normal values and quote embedded quotes", () => {
  assert.equal(csvCell('North "star"'), '"North ""star"""');
});
