import mongoose from "mongoose";

export const ACTIVITY_ENTITY_TYPES = [
  "lead",
  "contact",
  "note",
  "task",
  "project",
  "projectTask",
  "user",
];

const activitySchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    entityType: {
      type: String,
      enum: ACTIVITY_ENTITY_TYPES,
      required: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

activitySchema.index({ ownerId: 1, createdAt: -1 });
activitySchema.index({
  ownerId: 1,
  entityType: 1,
  entityId: 1,
  createdAt: -1,
});
activitySchema.index({ ownerId: 1, actorId: 1, createdAt: -1 });

export const Activity = mongoose.model("Activity", activitySchema);
