import { Activity } from "../models/Activity.js";
import { Lead } from "../models/Lead.js";
import { Note } from "../models/Note.js";
import { Task } from "../models/Task.js";
import { ApiError } from "../utils/ApiError.js";

export const deleteLeadBatch = async ({ ownerId, actorId, ids }) => {
  const leads = await Lead.find({ ownerId, _id: { $in: ids } }).select("_id");
  if (leads.length !== ids.length) {
    throw new ApiError(404, "One or more leads were not found");
  }

  const leadIds = leads.map((lead) => lead._id);
  const [hasNotes, hasTasks] = await Promise.all([
    Note.exists({ ownerId, leadId: { $in: leadIds } }),
    Task.exists({ ownerId, leadId: { $in: leadIds } }),
  ]);
  if (hasNotes || hasTasks) {
    throw new ApiError(
      409,
      "Cannot delete leads while they have linked notes or tasks",
    );
  }

  await Lead.deleteMany({ ownerId, _id: { $in: leadIds } });
  await Activity.insertMany(
    leadIds.map((entityId) => ({
      ownerId,
      actorId,
      entityType: "lead",
      entityId,
      action: "deleted",
      summary: "Lead deleted",
    })),
  );
  return { deletedCount: leadIds.length };
};

export const reorderLeadBatch = async ({ ownerId, actorId, updates }) => {
  const ids = updates.map((update) => update.id);
  const matchingCount = await Lead.countDocuments({
    ownerId,
    _id: { $in: ids },
  });
  if (matchingCount !== ids.length) {
    throw new ApiError(404, "One or more leads were not found");
  }

  await Lead.bulkWrite(
    updates.map((update) => ({
      updateOne: {
        filter: { _id: update.id, ownerId },
        update: {
          $set: {
            status: update.status,
            order: update.order,
            updatedBy: actorId,
            updatedAt: new Date(),
          },
        },
      },
    })),
  );
  await Activity.insertMany(
    updates.map((update) => ({
      ownerId,
      actorId,
      entityType: "lead",
      entityId: update.id,
      action: "status_changed",
      summary: "Lead moved in pipeline",
      metadata: { status: update.status, order: update.order },
    })),
  );
};
