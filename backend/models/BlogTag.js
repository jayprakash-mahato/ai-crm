import mongoose from "mongoose";
import { slugify } from "../utils/slugify.js";

const blogTagSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: [true, "Tag name is required"],
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    slug: {
      type: String,
      required: [true, "Tag slug is required"],
      trim: true,
      lowercase: true,
      minlength: 1,
      maxlength: 160,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Tag slug must contain only lowercase letters, numbers, and hyphen separators"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },
  },
  { timestamps: true },
);

blogTagSchema.pre("validate", function () {
  this.slug = slugify(this.slug || this.name);
});

blogTagSchema.index({ ownerId: 1, slug: 1 }, { unique: true });
blogTagSchema.index(
  { ownerId: 1, name: 1 },
  {
    unique: true,
    name: "ownerId_1_name_case_insensitive_unique",
    collation: { locale: "en", strength: 2 },
  },
);

export const BlogTag = mongoose.model("BlogTag", blogTagSchema);
