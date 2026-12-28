import { BlogCategory } from "../models/BlogCategory.js";
import { BlogPost } from "../models/BlogPost.js";
import { BlogTag } from "../models/BlogTag.js";
import { ApiError } from "../utils/ApiError.js";
import { slugify } from "../utils/slugify.js";

const models = {
  categories: { Model: BlogCategory, singular: "category" },
  tags: { Model: BlogTag, singular: "tag" },
};

const parsePositiveInteger = (value, fallback, maximum) => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ApiError(400, "Pagination values must be positive integers");
  }
  return Math.min(parsed, maximum);
};

const getConfig = (type) => {
  const config = models[type];
  if (!config) throw new ApiError(404, "Blog taxonomy not found");
  return config;
};

const assertUniqueTaxonomy = async ({
  Model,
  ownerId,
  name,
  slug,
  id,
  singular,
}) => {
  const filter = {
    ownerId,
    $or: [
      { name: name.trim() },
      { slug: slugify(slug || name) },
    ],
    ...(id ? { _id: { $ne: id } } : {}),
  };
  const duplicate = await Model.exists(filter).collation({
    locale: "en",
    strength: 2,
  });
  if (duplicate) {
    throw new ApiError(
      409,
      `A blog ${singular} with this name or slug already exists`,
    );
  }
};

export const listBlogTaxonomy = async ({ ownerId, type, query = {} }) => {
  const { Model } = getConfig(type);
  const allowedQuery = new Set(["page", "limit", "q", "usage"]);
  const unknown = Object.keys(query).find((key) => !allowedQuery.has(key));
  if (unknown) throw new ApiError(400, `Unsupported query parameter: ${unknown}`);

  const page = parsePositiveInteger(query.page, 1, 1000000);
  const limit = parsePositiveInteger(query.limit, 50, 100);
  if (
    query.q !== undefined &&
    (typeof query.q !== "string" || !query.q.trim() || query.q.length > 100)
  ) {
    throw new ApiError(400, "Search query must contain 1 to 100 characters");
  }
  const usage = query.usage || "all";
  if (!["all", "used", "unused"].includes(usage)) {
    throw new ApiError(400, "Usage filter must be all, used, or unused");
  }

  const filter = { ownerId };
  if (query.q !== undefined) {
    const search = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = ["name", "slug", "description"].map((field) => ({
      [field]: { $regex: search, $options: "i" },
    }));
  }
  const referenceMatch =
    type === "categories"
      ? { $eq: ["$category", "$$taxonomyId"] }
      : { $in: ["$$taxonomyId", "$tags"] };
  const [result = {}] = await Model.aggregate([
    { $match: filter },
    {
      $lookup: {
        from: BlogPost.collection.name,
        let: { taxonomyId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$ownerId", ownerId] },
                  referenceMatch,
                ],
              },
            },
          },
          { $count: "value" },
        ],
        as: "usageCount",
      },
    },
    {
      $addFields: {
        postCount: {
          $ifNull: [{ $arrayElemAt: ["$usageCount.value", 0] }, 0],
        },
      },
    },
    ...(usage === "used"
      ? [{ $match: { postCount: { $gt: 0 } } }]
      : usage === "unused"
        ? [{ $match: { postCount: 0 } }]
        : []),
    {
      $facet: {
        records: [
          { $sort: { name: 1, _id: 1 } },
          { $skip: (page - 1) * limit },
          { $limit: limit },
          { $project: { usageCount: 0 } },
        ],
        totals: [{ $count: "value" }],
      },
    },
  ]);
  const records = result.records || [];
  const total = result.totals?.[0]?.value || 0;
  return {
    [type]: records,
    count: records.length,
    total,
    page,
    pages: Math.ceil(total / limit),
  };
};

export const createBlogTaxonomy = async ({ ownerId, type, input }) => {
  const { Model, singular } = getConfig(type);
  await assertUniqueTaxonomy({
    Model,
    ownerId,
    name: input.name,
    slug: input.slug,
    singular,
  });
  try {
    return await Model.create({ ...input, ownerId });
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(
        409,
        `A blog ${singular} with this name or slug already exists`,
      );
    }
    throw error;
  }
};

export const updateBlogTaxonomy = async ({
  ownerId,
  type,
  id,
  updates,
}) => {
  const { Model, singular } = getConfig(type);
  const record = await Model.findOne({ _id: id, ownerId });
  if (!record) throw new ApiError(404, `Blog ${singular} not found`);
  const name = updates.name ?? record.name;
  const slug = updates.slug ?? record.slug;
  await assertUniqueTaxonomy({
    Model,
    ownerId,
    name,
    slug,
    id: record._id,
    singular,
  });
  Object.assign(record, updates);
  try {
    await record.save();
    return record;
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(
        409,
        `A blog ${singular} with this name or slug already exists`,
      );
    }
    throw error;
  }
};

export const deleteBlogTaxonomy = async ({ ownerId, type, id }) => {
  const { Model, singular } = getConfig(type);
  const record = await Model.findOne({ _id: id, ownerId });
  if (!record) throw new ApiError(404, `Blog ${singular} not found`);

  const referenceFilter =
    type === "categories"
      ? { ownerId, category: record._id }
      : { ownerId, tags: record._id };
  if (await BlogPost.exists(referenceFilter)) {
    throw new ApiError(
      409,
      `Cannot delete this ${singular} while blog posts use it`,
    );
  }
  await record.deleteOne();
  return { message: `Blog ${singular} deleted` };
};
