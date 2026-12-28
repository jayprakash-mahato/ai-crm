import mongoose from "mongoose";
import { BlogCategory } from "../models/BlogCategory.js";
import { BlogPost, BLOG_POST_STATUSES } from "../models/BlogPost.js";
import { BlogTag } from "../models/BlogTag.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";

const editableFields = [
  "title",
  "slug",
  "description",
  "content",
  "featuredImage",
  "category",
  "tags",
];
const populatedPost = [
  { path: "author", select: "name email profileImage" },
  { path: "category", select: "name slug description" },
  { path: "tags", select: "name slug" },
  { path: "reviewedBy", select: "name email" },
];

const parsePositiveInteger = (value, fallback, maximum) => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ApiError(400, "Pagination values must be positive integers");
  }
  return Math.min(parsed, maximum);
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const postFilter = ({ ownerId, user, postId }) => ({
  _id: postId,
  ownerId,
  ...(user.role === "user" ? { author: user._id } : {}),
});

const getPost = async ({ ownerId, user, postId }) => {
  if (!mongoose.isValidObjectId(postId)) {
    throw new ApiError(400, "Invalid post id");
  }
  const post = await BlogPost.findOne(postFilter({ ownerId, user, postId }));
  if (!post) throw new ApiError(404, "Blog post not found");
  return post;
};

const assertCategoryAndTags = async ({ ownerId, category, tags }) => {
  if (
    category !== undefined &&
    !(await BlogCategory.exists({ _id: category, ownerId }))
  ) {
    throw new ApiError(400, "Category was not found in this workspace");
  }

  if (tags !== undefined) {
    const tagIds = tags.map(String);
    if (new Set(tagIds).size !== tagIds.length) {
      throw new ApiError(400, "Blog tag ids must be unique");
    }
    const tagCount = await BlogTag.countDocuments({
      _id: { $in: tags },
      ownerId,
    });
    if (tagCount !== tags.length) {
      throw new ApiError(400, "One or more tags were not found in this workspace");
    }
  }
};

const toObject = (document) =>
  Object.fromEntries(
    Object.entries(document).filter(([field]) => editableFields.includes(field)),
  );

const assertAdmin = (actor) => {
  if (actor.role !== "owner") {
    throw new ApiError(403, "Admin access required");
  }
};

export const listBlogPosts = async ({ ownerId, user, query = {} }) => {
  const allowedQuery = new Set([
    "page",
    "limit",
    "status",
    "q",
    "category",
    "author",
    "sortBy",
    "sortOrder",
  ]);
  const unknown = Object.keys(query).find((key) => !allowedQuery.has(key));
  if (unknown) throw new ApiError(400, `Unsupported query parameter: ${unknown}`);

  const page = parsePositiveInteger(query.page, 1, 1000000);
  const limit = parsePositiveInteger(query.limit, 50, 100);
  const filter = {
    ownerId,
    ...(user.role === "user" ? { author: user._id } : {}),
  };

  if (query.status !== undefined) {
    if (!BLOG_POST_STATUSES.includes(query.status)) {
      throw new ApiError(400, "Invalid blog post status filter");
    }
    filter.status = query.status;
  }
  if (query.q !== undefined) {
    if (typeof query.q !== "string" || !query.q.trim() || query.q.length > 100) {
      throw new ApiError(400, "Search query must contain 1 to 100 characters");
    }
    const search = escapeRegex(query.q.trim());
    filter.$or = ["title", "description"].map((field) => ({
      [field]: { $regex: search, $options: "i" },
    }));
  }
  if (query.category !== undefined) {
    if (
      !mongoose.isValidObjectId(query.category) ||
      !(await BlogCategory.exists({ _id: query.category, ownerId }))
    ) {
      throw new ApiError(400, "Invalid blog category filter");
    }
    filter.category = query.category;
  }
  if (query.author !== undefined && user.role === "owner") {
    const authorFilter = {
      _id: query.author,
      $or: [
        { role: "owner", _id: ownerId },
        { role: "user", ownerId },
      ],
    };
    if (
      !mongoose.isValidObjectId(query.author) ||
      !(await User.exists(authorFilter))
    ) {
      throw new ApiError(400, "Invalid blog author filter");
    }
    filter.author = query.author;
  }

  const sortFields = new Set([
    "updatedAt",
    "createdAt",
    "title",
    "status",
    "publishedAt",
    "scheduledAt",
  ]);
  const sortBy = query.sortBy || "updatedAt";
  const sortOrder = query.sortOrder || "desc";
  if (!sortFields.has(sortBy)) throw new ApiError(400, "Invalid blog sort field");
  if (!["asc", "desc"].includes(sortOrder)) {
    throw new ApiError(400, "sortOrder must be asc or desc");
  }

  const [posts, total] = await Promise.all([
    BlogPost.find(filter)
      .populate(populatedPost)
      .sort({ [sortBy]: sortOrder === "asc" ? 1 : -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    BlogPost.countDocuments(filter),
  ]);
  return {
    posts,
    count: posts.length,
    total,
    page,
    pages: Math.ceil(total / limit),
  };
};

export const getBlogAnalytics = async ({ ownerId, user }) => {
  const match = {
    ownerId,
    ...(user.role === "user" ? { author: user._id } : {}),
  };
  const now = new Date();
  const startOfRange = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1),
  );
  const [result = {}] = await BlogPost.aggregate([
    { $match: match },
    {
      $facet: {
        totals: [{ $count: "count" }],
        statuses: [
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ],
        createdOverTime: [
          { $match: { createdAt: { $gte: startOfRange, $lte: now } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$createdAt",
                  timezone: "UTC",
                },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        authors: [
          { $group: { _id: "$author", count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
          {
            $lookup: {
              from: User.collection.name,
              localField: "_id",
              foreignField: "_id",
              as: "author",
            },
          },
          { $unwind: { path: "$author", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 1,
              count: 1,
              name: { $ifNull: ["$author.name", "Unknown author"] },
            },
          },
        ],
        categories: [
          { $group: { _id: "$category", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          {
            $lookup: {
              from: BlogCategory.collection.name,
              localField: "_id",
              foreignField: "_id",
              as: "category",
            },
          },
          { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 1,
              count: 1,
              name: { $ifNull: ["$category.name", "Uncategorized"] },
            },
          },
        ],
        recent: [
          { $unwind: "$statusHistory" },
          { $sort: { "statusHistory.changedAt": -1 } },
          { $limit: 10 },
          {
            $lookup: {
              from: User.collection.name,
              localField: "statusHistory.changedBy",
              foreignField: "_id",
              as: "actor",
            },
          },
          { $unwind: { path: "$actor", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: "$statusHistory._id",
              postId: "$_id",
              title: 1,
              status: "$statusHistory.status",
              activityAt: "$statusHistory.changedAt",
              comment: "$statusHistory.comment",
              actor: { $ifNull: ["$actor.name", "Unknown user"] },
            },
          },
        ],
      },
    },
  ]);
  const statusCounts = Object.fromEntries(
    BLOG_POST_STATUSES.map((status) => [status, 0]),
  );
  for (const item of result.statuses || []) {
    statusCounts[item._id] = item.count;
  }
  const createdCounts = new Map(
    (result.createdOverTime || []).map((item) => [item._id, item.count]),
  );
  const createdOverTime = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + index, 1),
    );
    const month = date.toISOString().slice(0, 7);
    return { month, count: createdCounts.get(month) || 0 };
  });
  return {
    total: result.totals?.[0]?.count || 0,
    statusCounts,
    createdOverTime,
    authors: result.authors || [],
    categories: result.categories || [],
    recent: result.recent || [],
  };
};

export const getBlogPost = async ({ ownerId, user, postId }) => {
  const post = await getPost({ ownerId, user, postId });
  return post.populate(populatedPost);
};

export const createBlogPost = async ({ ownerId, actor, input }) => {
  await assertCategoryAndTags({
    ownerId,
    category: input.category,
    tags: input.tags || [],
  });
  const post = await BlogPost.create({
    ...toObject(input),
    ownerId,
    author: actor._id,
    createdBy: actor._id,
    updatedBy: actor._id,
  });
  return post.populate(populatedPost);
};

export const updateBlogPost = async ({
  ownerId,
  actor,
  postId,
  updates,
}) => {
  const post = await getPost({ ownerId, user: actor, postId });
  if (
    actor.role === "user" &&
    !["Draft", "Rejected"].includes(post.status)
  ) {
    throw new ApiError(
      409,
      "Employees can edit only their own draft or rejected posts",
    );
  }

  const payload = toObject(updates);
  if (Object.keys(payload).length === 0) {
    throw new ApiError(400, "No supported fields provided");
  }
  await assertCategoryAndTags({
    ownerId,
    ...(payload.category !== undefined ? { category: payload.category } : {}),
    ...(payload.tags !== undefined ? { tags: payload.tags } : {}),
  });

  Object.assign(post, payload, { updatedBy: actor._id });
  if (actor.role === "user" && post.status === "Rejected") {
    post.status = "Draft";
    post.reviewComment = "";
    post.reviewedBy = null;
    post.reviewedAt = null;
  }
  await post.save();
  return post.populate(populatedPost);
};

export const deleteBlogPost = async ({ ownerId, actor, postId }) => {
  const post = await getPost({ ownerId, user: actor, postId });
  if (actor.role === "user" && ["Published", "Scheduled"].includes(post.status)) {
    throw new ApiError(
      409,
      "Employees cannot delete published or scheduled posts; ask an Admin to unpublish or unschedule them first",
    );
  }
  await post.deleteOne();
  return { message: "Blog post deleted" };
};

const changePostStatus = async ({
  ownerId,
  actor,
  postId,
  allowedStatuses,
  status,
  reviewComment,
  scheduledAt,
  historyComment,
}) => {
  const changedAt = new Date();
  const fields = { status, updatedBy: actor._id };
  if (reviewComment !== undefined) fields.reviewComment = reviewComment;
  if (["Approved", "Rejected"].includes(status)) {
    fields.reviewedBy = actor._id;
    fields.reviewedAt = changedAt;
  }
  if (status === "Pending Review") {
    fields.reviewComment = "";
    fields.reviewedBy = null;
    fields.reviewedAt = null;
  }
  if (status === "Published") {
    fields.scheduledAt = null;
    fields.publishedAt = changedAt;
  }
  if (status === "Approved") {
    fields.scheduledAt = null;
    fields.publishedAt = null;
  }
  if (status === "Scheduled") fields.scheduledAt = scheduledAt;
  if (status === "Archived") fields.archivedAt = changedAt;
  if (status === "Draft") {
    fields.archivedAt = null;
    fields.scheduledAt = null;
    fields.publishedAt = null;
    fields.reviewComment = "";
    fields.reviewedBy = null;
    fields.reviewedAt = null;
  }

  const post = await BlogPost.findOneAndUpdate(
    {
      ...postFilter({ ownerId, user: actor, postId }),
      status: { $in: allowedStatuses },
    },
    {
      $set: fields,
      $push: {
        statusHistory: {
          status,
          changedBy: actor._id,
          changedAt,
          comment: historyComment ?? reviewComment ?? "",
        },
      },
    },
    { new: true, runValidators: true },
  ).populate(populatedPost);
  if (!post) {
    await getPost({ ownerId, user: actor, postId });
    throw new ApiError(409, `Cannot change the post to ${status} from its current status`);
  }
  return post;
};

export const submitBlogPost = async ({ ownerId, actor, postId }) => {
  const post = await getPost({ ownerId, user: actor, postId });
  if (post.author.toString() !== actor._id.toString()) {
    throw new ApiError(403, "Only the post author can submit it for review");
  }
  return changePostStatus({
    ownerId,
    actor,
    postId,
    allowedStatuses: ["Draft", "Rejected"],
    status: "Pending Review",
  });
};

export const approveBlogPost = ({ ownerId, actor, postId }) => {
  assertAdmin(actor);
  return changePostStatus({
    ownerId,
    actor,
    postId,
    allowedStatuses: ["Pending Review"],
    status: "Approved",
  });
};

export const rejectBlogPost = ({ ownerId, actor, postId, reviewComment }) => {
  assertAdmin(actor);
  return changePostStatus({
    ownerId,
    actor,
    postId,
    allowedStatuses: ["Pending Review"],
    status: "Rejected",
    reviewComment,
  });
};

export const publishBlogPost = ({ ownerId, actor, postId }) => {
  assertAdmin(actor);
  return changePostStatus({
    ownerId,
    actor,
    postId,
    allowedStatuses: ["Approved", "Scheduled"],
    status: "Published",
  });
};

export const unpublishBlogPost = ({ ownerId, actor, postId }) => {
  assertAdmin(actor);
  return changePostStatus({
    ownerId,
    actor,
    postId,
    allowedStatuses: ["Published"],
    status: "Approved",
  });
};

export const scheduleBlogPost = ({ ownerId, actor, postId, scheduledAt }) => {
  assertAdmin(actor);
  const publishDate = new Date(scheduledAt);
  if (Number.isNaN(publishDate.getTime()) || publishDate <= new Date()) {
    throw new ApiError(400, "Scheduled date must be in the future");
  }
  return changePostStatus({
    ownerId,
    actor,
    postId,
    allowedStatuses: ["Approved"],
    status: "Scheduled",
    scheduledAt: publishDate,
  });
};

export const cancelScheduledBlogPost = ({ ownerId, actor, postId }) => {
  assertAdmin(actor);
  return changePostStatus({
    ownerId,
    actor,
    postId,
    allowedStatuses: ["Scheduled"],
    status: "Approved",
    historyComment: "Scheduled publishing canceled by Admin.",
  });
};

export const archiveBlogPost = ({ ownerId, actor, postId }) => {
  assertAdmin(actor);
  return changePostStatus({
    ownerId,
    actor,
    postId,
    allowedStatuses: BLOG_POST_STATUSES.filter((status) => status !== "Archived"),
    status: "Archived",
  });
};

export const restoreArchivedBlogPost = ({ ownerId, actor, postId }) => {
  assertAdmin(actor);
  return changePostStatus({
    ownerId,
    actor,
    postId,
    allowedStatuses: ["Archived"],
    status: "Draft",
    historyComment: "Restored from archive as Draft.",
  });
};
