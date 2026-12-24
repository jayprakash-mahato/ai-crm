import mongoose from "mongoose";

export const LEAD_STATUS = ["New", "Qualified", "Proposal", "Won", "Lost"];
export const LEAD_PRIORITIES = ["Low", "Medium", "High"];
export const LEAD_SOURCES = [
  "Website",
  "Referral",
  "Cold Outreach",
  "Social",
  "Event",
  "Other",
];

const leadSchema = new mongoose.Schema(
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
      required: [true, "Lead name is required"],
      trim: true,
      maxlength: 160,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
      maxlength: 254,
    },
    phone: {
      type: String,
      trim: true,
      default: "",
      maxlength: 40,
    },
    company: {
      type: String,
      trim: true,
      default: "",
      maxlength: 160,
    },
    title: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    contactId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Contact",
      default: null,
    },
    status: {
      type: String,
      enum: LEAD_STATUS,
      default: "New",
    },
    priority: {
      type: String,
      enum: LEAD_PRIORITIES,
      default: "Medium",
    },
    source: {
      type: String,
      enum: LEAD_SOURCES,
      default: "Other",
    },
    value: {
      type: Number,
      default: 0,
      min: 0,
    },
    notes: {
      type: String,
      trim: true,
      default: "",
      maxlength: 10000,
    },
    tags: {
      type: [{ type: String, trim: true, maxlength: 50 }],
      default: [],
    },
    aiSummary: {
      type: String,
      default: "",
      maxlength: 10000,
    },
    aiRiskScore: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },
    isFavorite: {
      type: Boolean,
      default: false,
    },
    order: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

leadSchema.virtual("jobTitle").get(function () {
  return this.title;
}).set(function (value) {
  this.title = value;
});
leadSchema.virtual("stage").get(function () {
  return this.status;
}).set(function (value) {
  this.status = value;
});
leadSchema.virtual("estimatedValue").get(function () {
  return this.value;
}).set(function (value) {
  this.value = value;
});
leadSchema.virtual("description").get(function () {
  return this.notes;
}).set(function (value) {
  this.notes = value;
});

leadSchema.index({ ownerId: 1, status: 1, order: 1 });
leadSchema.index({ ownerId: 1, priority: 1, status: 1 });
leadSchema.index({ ownerId: 1, source: 1, status: 1 });
leadSchema.index({ ownerId: 1, updatedAt: -1 });
leadSchema.index({ ownerId: 1, createdAt: -1, status: 1 });
leadSchema.index({ ownerId: 1, status: 1, value: -1, updatedAt: -1 });
leadSchema.index({ ownerId: 1, contactId: 1 });
leadSchema.index({ ownerId: 1, isFavorite: 1 });
leadSchema.index({ ownerId: 1, tags: 1 });
leadSchema.index({
  ownerId: 1,
  name: "text",
  company: "text",
  email: "text",
});

export const Lead = mongoose.model("Lead", leadSchema);
