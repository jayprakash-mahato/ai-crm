import mongoose from "mongoose";

export const TASK_STATUSES = [
  "Open",
  "In Progress",
  "Completed",
  "Cancelled",
];
export const TASK_PRIORITIES = ["Low", "Medium", "High"];

const taskSchema = new mongoose.Schema(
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
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    title: {
      type: String,
      required: [true, "Task title is required"],
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 10000,
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: "Open",
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: "Medium",
    },
    dueDate: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    leadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
      default: null,
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Contact",
      default: null,
    },
    order: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true },
);

taskSchema.index({ ownerId: 1, status: 1, dueDate: 1 });
taskSchema.index({ ownerId: 1, assignedTo: 1, status: 1, dueDate: 1 });
taskSchema.index({ ownerId: 1, leadId: 1, dueDate: 1 });
taskSchema.index({ ownerId: 1, contactId: 1, dueDate: 1 });
taskSchema.index({ ownerId: 1, title: "text", description: "text" });

export const Task = mongoose.model("Task", taskSchema);
