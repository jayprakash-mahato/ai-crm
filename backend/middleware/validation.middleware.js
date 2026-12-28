import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { LEAD_STATUS } from "../models/Lead.js";
import { PROJECT_PRIORITIES, PROJECT_STATUSES } from "../models/Project.js";
import {
  PROJECT_TASK_PRIORITIES,
  PROJECT_TASK_STATUSES,
} from "../models/ProjectTask.js";

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const matchesType = (value, type) => {
  switch (type) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "objectId":
      return mongoose.isValidObjectId(value);
    case "date":
      return typeof value === "string" && !Number.isNaN(Date.parse(value));
    case "object":
      return isPlainObject(value);
    default:
      return false;
  }
};

export const validateBody = ({ fields, allowUnknown = false, partial = false }) =>
  (req, _res, next) => {
    const body = req.body;
    if (!isPlainObject(body)) {
      return next(new ApiError(400, "Request body must be a JSON object"));
    }

    const errors = [];
    if (!allowUnknown) {
      for (const key of Object.keys(body)) {
        if (!(key in fields)) {
          errors.push({ field: key, message: "Field is not allowed" });
        }
      }
    }

    let providedFieldCount = 0;
    for (const [field, rule] of Object.entries(fields)) {
      const value = body[field];
      if (value === undefined) {
        if (!partial && rule.required) {
          errors.push({ field, message: "Field is required" });
        }
        continue;
      }
      providedFieldCount += 1;

      if (value === null && rule.nullable) continue;
      if (!matchesType(value, rule.type)) {
        errors.push({ field, message: `Must be a valid ${rule.type}` });
        continue;
      }
      if (rule.required && typeof value === "string" && !value.trim()) {
        errors.push({ field, message: "Field cannot be empty" });
        continue;
      }
      if (rule.minLength && value.length < rule.minLength) {
        errors.push({
          field,
          message: `Must contain at least ${rule.minLength} characters`,
        });
      }
      if (rule.maxLength && value.length > rule.maxLength) {
        errors.push({
          field,
          message: `Must contain no more than ${rule.maxLength} characters`,
        });
      }
      if (rule.maxBytes && Buffer.byteLength(value, "utf8") > rule.maxBytes) {
        errors.push({
          field,
          message: `Must not exceed ${rule.maxBytes} bytes`,
        });
      }
      if (rule.min !== undefined && value < rule.min) {
        errors.push({ field, message: `Must be at least ${rule.min}` });
      }
      if (rule.max !== undefined && value > rule.max) {
        errors.push({ field, message: `Must be no more than ${rule.max}` });
      }
      if (rule.enum && !rule.enum.includes(value)) {
        errors.push({ field, message: "Value is not allowed" });
      }
      if (rule.pattern && !rule.pattern.test(value)) {
        errors.push({ field, message: "Must have a valid format" });
      }
      if (rule.itemType && value.some((item) => !matchesType(item, rule.itemType))) {
        errors.push({
          field,
          message: `Every item must be a valid ${rule.itemType}`,
        });
      }
      if (rule.validate) {
        const message = rule.validate(value);
        if (message) errors.push({ field, message });
      }
    }

    if (partial && providedFieldCount === 0) {
      errors.push({ message: "At least one supported field is required" });
    }
    if (errors.length > 0) {
      return next(new ApiError(400, "Request validation failed", errors));
    }
    next();
  };

export const validateOptionalEmptyBody = (req, res, next) => {
  if (req.body === undefined) return next();
  return validateBody({ fields: {} })(req, res, next);
};

const modelFieldRule = (path) => {
  let type = path.instance.toLowerCase();
  let itemType;
  if (path.instance === "Array") {
    type = "array";
    itemType = path.caster?.instance?.toLowerCase();
    if (itemType === "objectid") itemType = "objectId";
  } else if (path.instance === "ObjectId") {
    type = "objectId";
  } else if (path.instance === "date") {
    type = "date";
  }

  return {
    type,
    itemType,
    required: Boolean(path.isRequired),
    nullable: path.options.default === null,
    minLength: path.options.minlength,
    maxLength: path.options.maxlength,
    min: path.options.min,
    max: path.options.max,
    enum: path.enumValues?.length ? path.enumValues : undefined,
    validate:
      path.options.match instanceof RegExp
        ? (value) =>
            path.options.match.test(value)
              ? undefined
              : "Must have a valid format"
        : undefined,
  };
};

export const validateModelBody = (Model, writableFields, { partial = false } = {}) => {
  const fields = Object.fromEntries(
    writableFields.map((field) => [
      field,
      modelFieldRule(Model.schema.path(field)),
    ]),
  );
  return validateBody({ fields, partial });
};

const emailRule = {
  type: "string",
  required: true,
  maxLength: 254,
  pattern: /^\S+@\S+\.\S+$/,
};
const passwordRule = {
  type: "string",
  required: true,
  minLength: 12,
  maxBytes: 72,
};
const loginPasswordRule = {
  ...passwordRule,
  minLength: 6,
};
const nameRule = {
  type: "string",
  required: true,
  minLength: 1,
  maxLength: 160,
};

export const validateRegisterBody = validateBody({
  fields: {
    name: nameRule,
    email: emailRule,
    password: passwordRule,
    company: { type: "string", maxLength: 160 },
  },
});

export const validateLoginBody = validateBody({
  fields: {
    email: emailRule,
    password: loginPasswordRule,
  },
});

export const validateCreateUserBody = validateBody({
  fields: {
    name: nameRule,
    email: emailRule,
    password: passwordRule,
    company: { type: "string", maxLength: 160 },
  },
});

export const validateUpdateUserBody = validateBody({
  fields: {
    name: nameRule,
    email: emailRule,
    company: { type: "string", maxLength: 160 },
    isActive: { type: "boolean" },
  },
  partial: true,
});

export const validateCreateEmployeeBody = validateBody({
  fields: {
    name: nameRule,
    email: emailRule,
    password: passwordRule,
    department: { type: "string", required: true, maxLength: 120 },
    designation: { type: "string", required: true, maxLength: 120 },
    profileImage: { type: "string", maxLength: 2048 },
  },
});

const blogPostFields = {
  title: {
    type: "string",
    required: true,
    minLength: 1,
    maxLength: 200,
  },
  slug: {
    type: "string",
    minLength: 1,
    maxLength: 200,
    pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/i,
  },
  description: { type: "string", maxLength: 1000 },
  content: {
    type: "string",
    required: true,
    minLength: 1,
    maxLength: 200000,
  },
  featuredImage: { type: "string", maxLength: 2048 },
  category: { type: "objectId", required: true },
  tags: {
    type: "array",
    itemType: "objectId",
    maxLength: 50,
    validate(tags) {
      return new Set(tags.map(String)).size === tags.length
        ? undefined
        : "Blog tag ids must be unique";
    },
  },
};

export const validateBlogCreateBody = validateBody({
  fields: blogPostFields,
});
export const validateBlogUpdateBody = validateBody({
  fields: {
    ...blogPostFields,
    title: { ...blogPostFields.title, required: false },
    content: { ...blogPostFields.content, required: false },
    category: { ...blogPostFields.category, required: false },
  },
  partial: true,
});
export const validateBlogRejectBody = validateBody({
  fields: {
    reviewComment: {
      type: "string",
      required: true,
      minLength: 1,
      maxLength: 2000,
    },
  },
});
export const validateBlogScheduleBody = validateBody({
  fields: {
    scheduledAt: { type: "date", required: true },
  },
});

const blogTaxonomyFields = (nameMaxLength) => ({
  name: {
    type: "string",
    required: true,
    minLength: 1,
    maxLength: nameMaxLength,
  },
  slug: {
    type: "string",
    minLength: 1,
    maxLength: 160,
    pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/i,
  },
  description: { type: "string", maxLength: 1000 },
});

export const validateCreateBlogCategoryBody = validateBody({
  fields: blogTaxonomyFields(120),
});
export const validateUpdateBlogCategoryBody = validateBody({
  fields: blogTaxonomyFields(120),
  partial: true,
});
export const validateCreateBlogTagBody = validateBody({
  fields: blogTaxonomyFields(80),
});
export const validateUpdateBlogTagBody = validateBody({
  fields: blogTaxonomyFields(80),
  partial: true,
});

export const validateUpdateEmployeeBody = validateBody({
  fields: {
    name: nameRule,
    email: emailRule,
    department: { type: "string", maxLength: 120 },
    designation: { type: "string", maxLength: 120 },
    profileImage: { type: "string", maxLength: 2048 },
  },
  partial: true,
});

export const validateEmployeeStatusBody = validateBody({
  fields: {
    isActive: { type: "boolean", required: true },
  },
});

const uniqueObjectIds = (ids) =>
  new Set(ids.map(String)).size === ids.length
    ? undefined
    : "Employee ids must be unique";
const projectDateFields = {
  startDate: { type: "date", required: true },
  deadline: { type: "date", required: true },
  name: { type: "string", required: true, minLength: 1, maxLength: 160 },
  description: { type: "string", maxLength: 10000 },
  priority: { type: "string", enum: PROJECT_PRIORITIES },
  status: { type: "string", enum: PROJECT_STATUSES },
  assignedEmployees: {
    type: "array",
    itemType: "objectId",
    maxLength: 200,
    validate: uniqueObjectIds,
  },
  budget: { type: "number", min: 0, nullable: true },
};

export const validateCreateProjectBody = validateBody({
  fields: projectDateFields,
});
export const validateUpdateProjectBody = validateBody({
  fields: projectDateFields,
  partial: true,
});

export const validateProjectDateRange = (req, _res, next) => {
  const { startDate, deadline } = req.body;
  if (
    startDate !== undefined &&
    deadline !== undefined &&
    new Date(startDate) > new Date(deadline)
  ) {
    return next(new ApiError(400, "Project deadline must be on or after start date"));
  }
  next();
};

const projectTaskFields = {
  title: { type: "string", required: true, minLength: 1, maxLength: 200 },
  description: { type: "string", maxLength: 10000 },
  projectId: { type: "objectId", required: true },
  assignedTo: { type: "objectId", required: true },
  priority: { type: "string", enum: PROJECT_TASK_PRIORITIES },
  status: { type: "string", enum: PROJECT_TASK_STATUSES },
  startDate: { type: "date", required: true },
  dueDate: { type: "date", required: true },
  estimatedHours: { type: "number", min: 0, nullable: true },
};

export const validateCreateProjectTaskBody = validateBody({
  fields: projectTaskFields,
});
export const validateUpdateProjectTaskBody = validateBody({
  fields: projectTaskFields,
  partial: true,
});
export const validateProjectTaskStatusBody = validateBody({
  fields: {
    status: {
      type: "string",
      required: true,
      enum: PROJECT_TASK_STATUSES,
    },
  },
});
export const validateProjectTaskCommentBody = validateBody({
  fields: {
    content: {
      type: "string",
      required: true,
      minLength: 1,
      maxLength: 3000,
    },
  },
});

export const validateProjectTaskDateRange = (req, _res, next) => {
  const { startDate, dueDate } = req.body;
  if (
    startDate !== undefined &&
    dueDate !== undefined &&
    new Date(startDate) > new Date(dueDate)
  ) {
    return next(new ApiError(400, "Task due date must be on or after start date"));
  }
  next();
};

export const validateObjectIdParam = (field = "id") => (req, _res, next) => {
  if (!mongoose.isValidObjectId(req.params[field])) {
    return next(new ApiError(400, `Invalid ${field}`));
  }
  next();
};

export const validateLeadReorderBody = validateBody({
  fields: {
    updates: {
      type: "array",
      required: true,
      minLength: 1,
      maxLength: 200,
      validate(updates) {
        const ids = [];
        for (const update of updates) {
          if (!isPlainObject(update)) {
            return "Each update must be an object";
          }
          if (
            Object.keys(update).some(
              (key) => !["id", "status", "order"].includes(key),
            )
          ) {
            return "Updates may only include id, status, and order";
          }
          if (!mongoose.isValidObjectId(update.id)) {
            return "Each update must include a valid lead id";
          }
          if (!LEAD_STATUS.includes(update.status)) {
            return "Each update must include a valid lead status";
          }
          if (
            typeof update.order !== "number" ||
            !Number.isFinite(update.order) ||
            update.order < 0
          ) {
            return "Each update must include a non-negative order";
          }
          ids.push(String(update.id));
        }
        if (updates.length === 0 || updates.length > 200) {
          return "Provide between 1 and 200 updates";
        }
        if (new Set(ids).size !== ids.length) {
          return "Lead ids must be unique";
        }
        return undefined;
      },
    },
  },
});

export const validateLeadBulkDeleteBody = validateBody({
  fields: {
    ids: {
      type: "array",
      required: true,
      minLength: 1,
      maxLength: 200,
      itemType: "objectId",
      validate(ids) {
        return new Set(ids.map(String)).size === ids.length
          ? undefined
          : "Lead ids must be unique";
      },
    },
  },
});
