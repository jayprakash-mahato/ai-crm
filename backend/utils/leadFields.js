import { ApiError } from "./ApiError.js";

const FIELD_ALIASES = {
  jobTitle: "title",
  stage: "status",
  estimatedValue: "value",
  description: "notes",
};

const normalizeLeadFields = (body) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) return body;

  const normalized = { ...body };
  for (const [apiField, modelField] of Object.entries(FIELD_ALIASES)) {
    if (!(apiField in normalized)) continue;
    if (modelField in normalized) {
      throw new ApiError(
        400,
        `Provide either ${apiField} or ${modelField}, not both`,
      );
    }
    normalized[modelField] = normalized[apiField];
    delete normalized[apiField];
  }
  return normalized;
};

export const normalizeLeadBody = (req, _res, next) => {
  try {
    req.body = normalizeLeadFields(req.body);
    next();
  } catch (error) {
    next(error);
  }
};

export const normalizeLeadQuery = (query) => {
  const normalized = { ...query };
  if (normalized.stage !== undefined) {
    if (normalized.status !== undefined) {
      throw new ApiError(400, "Provide either stage or status, not both");
    }
    normalized.status = normalized.stage;
    delete normalized.stage;
  }
  if (normalized.sortBy) {
    normalized.sortBy = FIELD_ALIASES[normalized.sortBy] || normalized.sortBy;
  }
  return normalized;
};
