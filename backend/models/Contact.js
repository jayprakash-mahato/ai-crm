import mongoose from "mongoose";

const contactSchema = new mongoose.Schema(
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
      required: [true, "Contact name is required"],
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
    tags: {
      type: [{ type: String, trim: true, maxlength: 50 }],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      default: "",
      maxlength: 10000,
    },
    isFavorite: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

contactSchema.index({ ownerId: 1, name: 1 });
contactSchema.index({ ownerId: 1, email: 1 });
contactSchema.index({ ownerId: 1, isFavorite: 1 });
contactSchema.index({ ownerId: 1, tags: 1 });
contactSchema.index({
  ownerId: 1,
  name: "text",
  company: "text",
  email: "text",
});

export const Contact = mongoose.model("Contact", contactSchema);
