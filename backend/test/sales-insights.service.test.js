import assert from "node:assert/strict";
import test from "node:test";
import { compileResponseSchema } from "../services/gemini.service.js";
import {
  formatTenantSalesMetrics,
  SALES_INSIGHTS_SCHEMA,
} from "../services/sales-insights.service.js";

test("sales insight schema restricts scores, impact, and recommendation priority", () => {
  const validate = compileResponseSchema(SALES_INSIGHTS_SCHEMA);
  const valid = {
    healthScore: 60,
    observations: [
      {
        title: "Open pipeline",
        description: "Two open opportunities are represented in the pipeline.",
        impact: "medium",
      },
    ],
    recommendations: [
      {
        title: "Review overdue tasks",
        description: "Four open follow-up tasks are past due.",
        priority: "high",
        action: "Review and reschedule the overdue tasks.",
      },
    ],
  };

  assert.equal(validate(valid), true);
  assert.equal(validate({ ...valid, healthScore: 101 }), false);
  assert.equal(validate({ ...valid, healthScore: -1 }), false);
  assert.equal(
    validate({
      ...valid,
      observations: [{ ...valid.observations[0], impact: "critical" }],
    }),
    false,
  );
  assert.equal(
    validate({
      ...valid,
      recommendations: [{ ...valid.recommendations[0], priority: "urgent" }],
    }),
    false,
  );
  assert.equal(validate({ ...valid, unexpected: true }), false);
});

test("aggregate metrics calculate conversion and open value without personal data", () => {
  const metrics = formatTenantSalesMetrics({
    leadMetrics: {
      totals: [
        {
          totalLeads: 4,
          wonCount: 1,
          wonValue: 500,
          lostCount: 1,
          lostValue: 100,
        },
      ],
      stages: [
        { _id: "New", count: 1, value: 100 },
        { _id: "Qualified", count: 1, value: 200 },
        { _id: "Won", count: 1, value: 500 },
        { _id: "Lost", count: 1, value: 100 },
      ],
      leadSources: [{ _id: "Referral", count: 2 }],
    },
    overdueFollowUpTasks: 3,
    activityMetrics: [
      {
        total: [{ count: 6 }],
        breakdown: [
          { _id: { entityType: "lead", action: "created" }, count: 6 },
        ],
      },
    ],
  });

  assert.equal(metrics.totalLeads, 4);
  assert.equal(metrics.leadConversionRate, 25);
  assert.equal(metrics.openDealValues.total, 300);
  assert.deepEqual(metrics.wonDeals, { count: 1, value: 500 });
  assert.deepEqual(metrics.lostDeals, { count: 1, value: 100 });
  assert.equal(metrics.overdueFollowUpTasks, 3);
  assert.equal(metrics.recentActivity.total, 6);
  assert.equal(JSON.stringify(metrics).includes("lead name"), false);
  assert.equal(JSON.stringify(metrics).includes("email"), false);
});

test("empty sales metrics leave conversion unknown and values at zero", () => {
  const metrics = formatTenantSalesMetrics();
  assert.equal(metrics.totalLeads, 0);
  assert.equal(metrics.leadConversionRate, null);
  assert.equal(metrics.openDealValues.total, 0);
  assert.equal(metrics.overdueFollowUpTasks, 0);
  assert.equal(metrics.recentActivity.total, 0);
});
