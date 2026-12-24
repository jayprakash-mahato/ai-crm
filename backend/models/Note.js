import mongoose from "mongoose";

const noteSchema = new mongoose.Schema(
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
    content: {
      type: String,
      required: [true, "Note content is required"],
      trim: true,
      maxlength: 20000,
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
    isPinned: {
      type: Boolean,
      default: false,
    },
    tags: {
      type: [{ type: String, trim: true, maxlength: 50 }],
      default: [],
    },
  },
  { timestamps: true },
);

noteSchema.index({ ownerId: 1, isPinned: -1, updatedAt: -1 });
noteSchema.index({ ownerId: 1, leadId: 1, createdAt: -1 });
noteSchema.index({ ownerId: 1, contactId: 1, createdAt: -1 });
noteSchema.index({ ownerId: 1, tags: 1 });
noteSchema.index({ ownerId: 1, content: "text" });

export const Note = mongoose.model("Note", noteSchema);
