import { Activity } from "../models/Activity.js";
import { Contact } from "../models/Contact.js";
import { Lead } from "../models/Lead.js";
import { Task } from "../models/Task.js";

const STAGES = ["New", "Qualified", "Proposal", "Won", "Lost"];

export const getTenantOverview = async (ownerId) => {
  const now = new Date();
  const trendStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1),
  );
  const [
    leadStats,
    totalContacts,
    taskStats,
    recentLeads,
    trendStats,
    recentActivity,
  ] = await Promise.all([
    Lead.aggregate([
      { $match: { ownerId } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          value: { $sum: "$value" },
        },
      },
    ]),
    Contact.countDocuments({ ownerId }),
    Task.aggregate([
      { $match: { ownerId } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          open: {
            $sum: {
              $cond: [{ $in: ["$status", ["Open", "In Progress"]] }, 1, 0],
            },
          },
          overdue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $lt: ["$dueDate", now] },
                    { $ne: ["$dueDate", null] },
                    { $ne: ["$status", "Completed"] },
                    { $ne: ["$status", "Cancelled"] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    Lead.find({ ownerId })
      .sort({ updatedAt: -1 })
      .limit(6)
      .select("name company status value updatedAt"),
    Lead.aggregate([
      { $match: { ownerId, createdAt: { $gte: trendStart } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          leads: { $sum: 1 },
          won: {
            $sum: {
              $cond: [{ $eq: ["$status", "Won"] }, "$value", 0],
            },
          },
        },
      },
    ]),
    Activity.find({ ownerId })
      .sort({ createdAt: -1 })
      .limit(8)
      .select("actorId entityType entityId action summary createdAt"),
  ]);

  const byStage = Object.fromEntries(
    STAGES.map((stage) => [stage, { count: 0, value: 0 }]),
  );
  for (const item of leadStats) {
    if (item._id in byStage) {
      byStage[item._id] = { count: item.count, value: item.value };
    }
  }

  const totalLeads = leadStats.reduce((sum, item) => sum + item.count, 0);
  const pipelineValue = leadStats.reduce((sum, item) => sum + item.value, 0);
  const wonValue = byStage.Won.value;
  const closedCount = byStage.Won.count + byStage.Lost.count;
  const tasks = taskStats[0] || { total: 0, open: 0, overdue: 0 };
  const trendByMonth = new Map(trendStats.map((item) => [item._id, item]));
  const trend = Array.from({ length: 6 }, (_value, index) => {
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1),
    );
    const key = `${monthStart.getUTCFullYear()}-${String(
      monthStart.getUTCMonth() + 1,
    ).padStart(2, "0")}`;
    const month = trendByMonth.get(key);
    return {
      month: monthStart.toLocaleString("en-US", {
        month: "short",
        timeZone: "UTC",
      }),
      leads: month?.leads || 0,
      won: month?.won || 0,
    };
  });

  return {
    stats: {
      totalLeads,
      totalContacts,
      totalTasks: tasks.total,
      pipelineValue,
      revenueWon: wonValue,
      openTasks: tasks.open,
      overdueTasks: tasks.overdue,
      conversionRate: closedCount
        ? Math.round((byStage.Won.count / closedCount) * 100)
        : 0,
    },
    pipeline: STAGES.map((stage) => ({
      stage,
      count: byStage[stage].count,
      value: byStage[stage].value,
    })),
    trend,
    recentLeads: recentLeads.map((lead) => ({
      id: lead._id.toString(),
      name: lead.name,
      company: lead.company,
      status: lead.status,
      value: lead.value,
      updatedAt: lead.updatedAt,
    })),
    recentActivity,
  };
};
