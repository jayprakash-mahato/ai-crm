import mongoose from "mongoose";

export const PROJECT_PRIORITIES = ["Low", "Medium", "High"];
export const PROJECT_STATUSES = [
  "Planning",
  "Active",
  "Completed",
  "On Hold",
];

const projectSchema = new mongoose.Schema(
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
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 10000,
    },
    startDate: {
      type: Date,
      required: true,
    },
    deadline: {
      type: Date,
      required: true,
    },
    priority: {
      type: String,
      enum: PROJECT_PRIORITIES,
      default: "Medium",
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: "Planning",
    },
    assignedEmployees: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
      ],
      default: [],
    },
    budget: {
      type: Number,
      min: 0,
      default: null,
    },
  },
  { timestamps: true },
);

projectSchema.index({ ownerId: 1, status: 1, deadline: 1 });
projectSchema.index({ ownerId: 1, assignedEmployees: 1, status: 1 });
projectSchema.index({ ownerId: 1, name: 1 });

export const Project = mongoose.model("Project", projectSchema);
