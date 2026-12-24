import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { recordActivity } from "./activity.service.js";

const pickFields = (body, fields) =>
  Object.fromEntries(
    Object.entries(body).filter(([key]) => fields.includes(key)),
  );

const parseInteger = (value, fallback, maximum) => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ApiError(400, "Pagination values must be positive integers");
  }
  return Math.min(parsed, maximum);
};

const parseFilter = (key, value, config) => {
  if (typeof value !== "string" || value.length > 200) {
    throw new ApiError(400, `Invalid ${key} filter`);
  }
  if (config.booleanFilters?.includes(key)) {
    if (value !== "true" && value !== "false") {
      throw new ApiError(400, `Invalid ${key} filter`);
    }
    return value === "true";
  }
  if (
    config.objectIdFilters?.includes(key) &&
    !mongoose.isValidObjectId(value)
  ) {
    throw new ApiError(400, `Invalid ${key} filter`);
  }
  const enumValues = config.enumFilters?.[key];
  if (enumValues && !enumValues.includes(value)) {
    throw new ApiError(400, `Invalid ${key} filter`);
  }
  return value;
};

const validateReferences = async (data, ownerId, references) => {
  for (const [field, Model] of Object.entries(references || {})) {
    if (!(field in data)) continue;
    const id = data[field];
    if (id === null || id === "") {
      data[field] = null;
      continue;
    }
    if (!mongoose.isValidObjectId(id)) {
      throw new ApiError(400, `Invalid ${field}`);
    }
    const relatedRecord = await Model.exists({ _id: id, ownerId });
    if (!relatedRecord) {
      throw new ApiError(404, `Related ${field} was not found`);
    }
  }
};

const buildListCriteria = (config, ownerId, query) => {
  const page = parseInteger(query.page, 1, 1000000);
  const limit = parseInteger(query.limit, 50, 100);
  const filter = { ownerId };

  for (const key of config.filters) {
    if (query[key] !== undefined) {
      filter[key] = parseFilter(key, query[key], config);
    }
  }
  if (config.queryFilter) {
    Object.assign(filter, config.queryFilter(query));
  }

  if (query.q !== undefined) {
    const search = query.q;
    if (
      typeof search !== "string" ||
      !search.trim() ||
      search.length > 100
    ) {
      throw new ApiError(
        400,
        "Search query must contain 1 to 100 characters",
      );
    }
    if (config.textSearch) {
      filter.$text = { $search: search.trim() };
    } else {
      const escaped = search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = config.searchFields.map((field) => ({
        [field]: { $regex: escaped, $options: "i" },
      }));
    }
  }

  const sortField = query.sortBy || config.defaultSort[0];
  if (!config.sortFields.includes(sortField)) {
    throw new ApiError(400, "Invalid sort field");
  }
  const sortDirection = query.sortOrder || config.defaultSort[1];
  if (sortDirection !== "asc" && sortDirection !== "desc") {
    throw new ApiError(400, "sortOrder must be asc or desc");
  }

  return {
    filter,
    page,
    limit,
    sort: { [sortField]: sortDirection === "asc" ? 1 : -1 },
  };
};

export const createResourceService = (config) => {
  const writeActivity = (context, document, action, summary, metadata) =>
    recordActivity({
      ownerId: context.ownerId,
      actorId: context.actorId,
      entityType: config.entityType,
      entityId: document._id,
      action,
      summary,
      ...(metadata ? { metadata } : {}),
    });

  return {
    async list({ ownerId, query }) {
      const { filter, page, limit, sort } = buildListCriteria(
        config,
        ownerId,
        query,
      );

      const [documents, total] = await Promise.all([
        config.Model.find(filter)
          .sort(sort)
          .skip((page - 1) * limit)
          .limit(limit),
        config.Model.countDocuments(filter),
      ]);
      return {
        count: documents.length,
        total,
        page,
        pages: Math.ceil(total / limit),
        [config.plural]: documents,
      };
    },

    findCursor({ ownerId, query }) {
      const { filter, sort } = buildListCriteria(config, ownerId, query);
      return config.Model.find(filter).sort(sort).lean().cursor();
    },

    async get({ ownerId, id }) {
      const document = await config.Model.findOne({ _id: id, ownerId });
      if (!document) throw new ApiError(404, `${config.label} not found`);
      return document;
    },

    async create({ ownerId, actorId, body }) {
      const payload = pickFields(body, config.fields);
      await validateReferences(payload, ownerId, config.references);

      if (config.Model.modelName === "Task" && payload.status === "Completed") {
        payload.completedAt = new Date();
      }
      const document = await config.Model.create({
        ...payload,
        ownerId,
        createdBy: actorId,
        ...(config.Model.modelName !== "Task" ? { updatedBy: actorId } : {}),
      });
      await writeActivity(
        { ownerId, actorId },
        document,
        "created",
        `${config.label} created`,
      );
      return document;
    },

    async update({ ownerId, actorId, id, body }) {
      const payload = pickFields(body, config.fields);
      if (Object.keys(payload).length === 0) {
        throw new ApiError(400, "No supported fields provided");
      }
      await validateReferences(payload, ownerId, config.references);

      const document = await config.Model.findOne({ _id: id, ownerId });
      if (!document) throw new ApiError(404, `${config.label} not found`);

      const previousStatus = document.status;
      Object.assign(document, payload);
      if (config.Model.modelName !== "Task") {
        document.updatedBy = actorId;
      } else if (payload.status === "Completed" && !document.completedAt) {
        document.completedAt = new Date();
      } else if (payload.status && payload.status !== "Completed") {
        document.completedAt = null;
      }

      await document.save();
      const statusChanged =
        payload.status !== undefined && payload.status !== previousStatus;
      await writeActivity(
        { ownerId, actorId },
        document,
        statusChanged ? "status_changed" : "updated",
        statusChanged
          ? `${config.label} status changed`
          : `${config.label} updated`,
        { changedFields: Object.keys(payload) },
      );
      return document;
    },

    async remove({ ownerId, actorId, id }) {
      const document = await config.Model.findOne({ _id: id, ownerId });
      if (!document) throw new ApiError(404, `${config.label} not found`);

      for (const check of config.deleteChecks || []) {
        const referenced = await check.Model.exists({
          ownerId,
          [check.field]: document._id,
        });
        if (referenced) {
          throw new ApiError(
            409,
            `Cannot delete ${config.label.toLowerCase()} while it has linked ${check.label}`,
          );
        }
      }

      await document.deleteOne();
      await writeActivity(
        { ownerId, actorId },
        document,
        "deleted",
        `${config.label} deleted`,
      );
    },
  };
};
