import { Activity } from "../models/Activity.js";
import { Lead } from "../models/Lead.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";

const STAGES = ["New", "Qualified", "Proposal", "Won", "Lost"];
const OPEN_STAGES = ["New", "Qualified", "Proposal"];
const DAY_MS = 24 * 60 * 60 * 1000;

const toDateKey = (date) => date.toISOString().slice(0, 10);

const parseDateKey = (value, field) => {
  if (value === undefined) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(400, `${field} must use YYYY-MM-DD format`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || toDateKey(parsed) !== value) {
    throw new ApiError(400, `${field} is not a valid date`);
  }
  return parsed;
};

const getDateRange = (startDate, endDate) => {
  const now = new Date();
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const parsedStart = parseDateKey(startDate, "startDate");
  const parsedEnd = parseDateKey(endDate, "endDate");
  const start = parsedStart || new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1),
  );
  const end = parsedEnd || today;

  if (start > end) {
    throw new ApiError(400, "startDate must be on or before endDate");
  }

  return {
    startDate: toDateKey(start),
    endDate: toDateKey(end),
    startAt: start,
    endBefore: new Date(end.getTime() + DAY_MS),
  };
};

const monthKey = (date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;

const formatMonth = (date) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);

const fillMonthlySeries = (startDate, endDate, records, valueKey) => {
  const recordByMonth = new Map(records.map((record) => [record._id, record]));
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  const months = [];

  for (
    let cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    cursor <= end;
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1))
  ) {
    const record = recordByMonth.get(monthKey(cursor));
    months.push({
      month: formatMonth(cursor),
      [valueKey]: record?.[valueKey] || 0,
    });
  }
  return months;
};

export const getTenantOverview = async (ownerId, query = {}) => {
  const range = getDateRange(query.startDate, query.endDate);
  const dateMatch = { createdAt: { $gte: range.startAt, $lt: range.endBefore } };
  const updatedDateMatch = {
    updatedAt: { $gte: range.startAt, $lt: range.endBefore },
  };

  const [result] = await User.aggregate([
    { $match: { _id: ownerId } },
    { $project: { _id: 1 } },
    {
      $lookup: {
        from: Lead.collection.name,
        let: { workspaceId: "$_id" },
        pipeline: [
          { $match: { $expr: { $eq: ["$ownerId", "$$workspaceId"] } } },
          {
            $facet: {
              lifetime: [
                {
                  $group: {
                    _id: null,
                    totalLeads: { $sum: 1 },
                    pipelineValue: {
                      $sum: {
                        $cond: [
                          { $in: ["$status", ["Won", "Lost"]] },
                          0,
                          { $ifNull: ["$value", 0] },
                        ],
                      },
                    },
                  },
                },
              ],
              newLeads: [
                { $match: dateMatch },
                {
                  $group: {
                    _id: null,
                    newLeads: {
                      $sum: {
                        $cond: [{ $eq: ["$status", "New"] }, 1, 0],
                      },
                    },
                  },
                },
              ],
              pipelineEngagement: [
                { $match: dateMatch },
                {
                  $group: {
                    _id: "$status",
                    count: { $sum: 1 },
                    value: { $sum: { $ifNull: ["$value", 0] } },
                  },
                },
              ],
              leadsBySource: [
                { $match: dateMatch },
                {
                  $group: {
                    _id: { $ifNull: ["$source", "Other"] },
                    count: { $sum: 1 },
                  },
                },
                { $sort: { count: -1, _id: 1 } },
              ],
              leadTrend: [
                { $match: dateMatch },
                {
                  $group: {
                    _id: {
                      $dateToString: {
                        format: "%Y-%m",
                        date: "$createdAt",
                        timezone: "UTC",
                      },
                    },
                    leads: { $sum: 1 },
                  },
                },
                { $sort: { _id: 1 } },
              ],
              wonDeals: [
                { $match: { status: "Won", ...updatedDateMatch } },
                {
                  $group: {
                    _id: null,
                    count: { $sum: 1 },
                    revenue: { $sum: { $ifNull: ["$value", 0] } },
                  },
                },
              ],
              lostDeals: [
                { $match: { status: "Lost", ...updatedDateMatch } },
                { $count: "count" },
              ],
              revenueTrend: [
                { $match: { status: "Won", ...updatedDateMatch } },
                {
                  $group: {
                    _id: {
                      $dateToString: {
                        format: "%Y-%m",
                        date: "$updatedAt",
                        timezone: "UTC",
                      },
                    },
                    revenue: { $sum: { $ifNull: ["$value", 0] } },
                  },
                },
                { $sort: { _id: 1 } },
              ],
              topOpenDeals: [
                { $match: { status: { $in: OPEN_STAGES } } },
                { $sort: { value: -1, updatedAt: -1, _id: 1 } },
                { $limit: 5 },
                {
                  $project: {
                    _id: 1,
                    name: 1,
                    company: 1,
                    status: 1,
                    value: 1,
                    priority: 1,
                    updatedAt: 1,
                  },
                },
              ],
            },
          },
          {
            $project: {
              lifetime: {
                $ifNull: [
                  { $arrayElemAt: ["$lifetime", 0] },
                  { totalLeads: 0, pipelineValue: 0 },
                ],
              },
              newLeads: {
                $ifNull: [
                  { $arrayElemAt: ["$newLeads", 0] },
                  { newLeads: 0 },
                ],
              },
              pipelineEngagement: 1,
              leadsBySource: 1,
              leadTrend: 1,
              wonDeals: {
                $ifNull: [
                  { $arrayElemAt: ["$wonDeals", 0] },
                  { count: 0, revenue: 0 },
                ],
              },
              lostDeals: {
                $ifNull: [
                  { $arrayElemAt: ["$lostDeals", 0] },
                  { count: 0 },
                ],
              },
              revenueTrend: 1,
              topOpenDeals: 1,
            },
          },
        ],
        as: "leadAnalytics",
      },
    },
    {
      $lookup: {
        from: Activity.collection.name,
        let: { workspaceId: "$_id" },
        pipeline: [
          { $match: { $expr: { $eq: ["$ownerId", "$$workspaceId"] } } },
          { $match: { createdAt: { $gte: range.startAt, $lt: range.endBefore } } },
          { $sort: { createdAt: -1 } },
          { $limit: 12 },
          {
            $lookup: {
              from: User.collection.name,
              let: { actorId: "$actorId", workspaceId: "$ownerId" },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        { $eq: ["$_id", "$$actorId"] },
                        {
                          $or: [
                            { $eq: ["$ownerId", "$$workspaceId"] },
                            { $eq: ["$_id", "$$workspaceId"] },
                          ],
                        },
                      ],
                    },
                  },
                },
                { $project: { name: 1 } },
              ],
              as: "actor",
            },
          },
          { $unwind: { path: "$actor", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 1,
              entityType: 1,
              entityId: 1,
              action: 1,
              summary: 1,
              createdAt: 1,
              actorName: { $ifNull: ["$actor.name", "Workspace member"] },
            },
          },
        ],
        as: "recentActivity",
      },
    },
    {
      $project: {
        _id: 0,
        leadAnalytics: { $arrayElemAt: ["$leadAnalytics", 0] },
        recentActivity: 1,
      },
    },
  ]);

  const analytics = result?.leadAnalytics || {};
  const lifetime = analytics.lifetime || {};
  const wonDeals = analytics.wonDeals || {};
  const lostDeals = analytics.lostDeals || {};
  const stageMap = new Map(
    (analytics.pipelineEngagement || []).map((stage) => [stage._id, stage]),
  );
  const leadTrend = fillMonthlySeries(
    range.startDate,
    range.endDate,
    analytics.leadTrend || [],
    "leads",
  );
  const revenueTrend = fillMonthlySeries(
    range.startDate,
    range.endDate,
    analytics.revenueTrend || [],
    "revenue",
  );

  return {
    range: { startDate: range.startDate, endDate: range.endDate },
    stats: {
      totalLeads: lifetime.totalLeads || 0,
      newLeads: analytics.newLeads?.newLeads || 0,
      wonDeals: wonDeals.count || 0,
      lostDeals: lostDeals.count || 0,
      pipelineValue: lifetime.pipelineValue || 0,
      revenueWon: wonDeals.revenue || 0,
    },
    charts: {
      pipelineEngagement: STAGES.map((stage) => {
        const values = stageMap.get(stage);
        return {
          stage,
          count: values?.count || 0,
          value: values?.value || 0,
        };
      }),
      leadTrend,
      revenueTrend,
      leadsBySource: (analytics.leadsBySource || []).map((source) => ({
        source: source._id,
        count: source.count,
      })),
    },
    topOpenDeals: analytics.topOpenDeals || [],
    recentActivity: result?.recentActivity || [],
  };
};
