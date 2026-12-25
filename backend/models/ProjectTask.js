import mongoose from "mongoose";

export const PROJECT_TASK_PRIORITIES = ["Low", "Medium", "High", "Urgent"];
export const PROJECT_TASK_STATUSES = [
  "Todo",
  "In Progress",
  "Review",
  "Completed",
];

const commentSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const projectTaskSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 10000,
    },
    priority: {
      type: String,
      enum: PROJECT_TASK_PRIORITIES,
      default: "Medium",
    },
    status: {
      type: String,
      enum: PROJECT_TASK_STATUSES,
      default: "Todo",
    },
    startDate: {
      type: Date,
      required: true,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    estimatedHours: {
      type: Number,
      min: 0,
      default: null,
    },
    comments: {
      type: [commentSchema],
      default: [],
    },
  },
  { timestamps: true },
);

projectTaskSchema.index({ ownerId: 1, projectId: 1, status: 1, dueDate: 1 });
projectTaskSchema.index({ ownerId: 1, assignedTo: 1, status: 1, dueDate: 1 });
projectTaskSchema.index({ ownerId: 1, updatedAt: -1 });

export const ProjectTask = mongoose.model("ProjectTask", projectTaskSchema);
