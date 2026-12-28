import mongoose from "mongoose";
import { slugify } from "../utils/slugify.js";

const blogCategorySchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: [true, "Category name is required"],
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: [true, "Category slug is required"],
      trim: true,
      lowercase: true,
      minlength: 1,
      maxlength: 160,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Category slug must contain only lowercase letters, numbers, and hyphen separators"],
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

blogCategorySchema.pre("validate", function () {
  this.slug = slugify(this.slug || this.name);
});

blogCategorySchema.index({ ownerId: 1, slug: 1 }, { unique: true });
blogCategorySchema.index(
  { ownerId: 1, name: 1 },
  {
    unique: true,
    name: "ownerId_1_name_case_insensitive_unique",
    collation: { locale: "en", strength: 2 },
  },
);

export const BlogCategory = mongoose.model("BlogCategory", blogCategorySchema);
