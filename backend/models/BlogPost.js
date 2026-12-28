import mongoose from "mongoose";

export const BLOG_POST_STATUSES = [
  "Draft",
  "Pending Review",
  "Approved",
  "Published",
  "Rejected",
  "Scheduled",
  "Archived",
];

const slugify = (value) =>
  String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: BLOG_POST_STATUSES,
      required: true,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    comment: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },
  },
  { _id: true },
);

const blogPostSchema = new mongoose.Schema(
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
    title: {
      type: String,
      required: [true, "Blog title is required"],
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    slug: {
      type: String,
      required: [true, "Blog slug is required"],
      trim: true,
      lowercase: true,
      minlength: 1,
      maxlength: 200,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Blog slug must contain only lowercase letters, numbers, and hyphen separators"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },
    content: {
      type: String,
      required: [true, "Blog content is required"],
      trim: true,
      maxlength: 200000,
    },
    featuredImage: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2048,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Blog author is required"],
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BlogCategory",
      required: [true, "Blog category is required"],
    },
    tags: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "BlogTag",
        },
      ],
      default: [],
    },
    status: {
      type: String,
      enum: BLOG_POST_STATUSES,
      default: "Draft",
    },
    reviewComment: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    scheduledAt: {
      type: Date,
      default: null,
    },
    readingTime: {
      type: Number,
      min: 0,
      default: 0,
    },
    wordCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    archivedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

blogPostSchema.pre("validate", function () {
  this.slug = slugify(
    this.isModified("title") && !this.isModified("slug")
      ? this.title
      : this.slug || this.title,
  );

  if (this.isNew && this.statusHistory.length === 0) {
    this.statusHistory.push({
      status: this.status,
      changedBy: this.updatedBy || this.createdBy || this.author,
      changedAt: new Date(),
    });
  }

  const text = String(this.content || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&amp;|&lt;|&gt;|&quot;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = text ? text.split(" ").filter(Boolean) : [];
  this.wordCount = words.length;
  this.readingTime = words.length === 0 ? 0 : Math.ceil(words.length / 200);

  if (this.status === "Scheduled" && !this.scheduledAt) {
    this.invalidate("scheduledAt", "Scheduled posts must have a scheduledAt date");
  }
  if (this.status === "Archived" && !this.archivedAt) {
    this.archivedAt = new Date();
  }
});

blogPostSchema.pre("save", function () {
  if (this.isModified("status") && !this.isNew) {
    const actorId = this.updatedBy || this.createdBy || this.author;
    this.statusHistory.push({
      status: this.status,
      changedBy: actorId,
      changedAt: new Date(),
      comment: this.reviewComment || "",
    });
  }

  if (this.status === "Published" && !this.publishedAt) {
    this.publishedAt = new Date();
  }
  if (this.status === "Scheduled" && !this.scheduledAt) {
    this.scheduledAt = new Date();
  }
  if (this.status === "Archived" && !this.archivedAt) {
    this.archivedAt = new Date();
  }
});

blogPostSchema.index({ ownerId: 1, slug: 1 }, { unique: true });
blogPostSchema.index({ ownerId: 1, author: 1, status: 1, updatedAt: -1 });
blogPostSchema.index({ ownerId: 1, status: 1, publishedAt: -1 });
blogPostSchema.index({ ownerId: 1, status: 1, scheduledAt: 1 });
blogPostSchema.index({ status: 1, scheduledAt: 1, _id: 1 });
blogPostSchema.index({ ownerId: 1, category: 1, status: 1 });
blogPostSchema.index({ ownerId: 1, tags: 1 });
blogPostSchema.index({ ownerId: 1, title: "text", description: "text", content: "text" });

export const BlogPost = mongoose.model("BlogPost", blogPostSchema);
