import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

export const notFound = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

export const errorHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);

  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || "Internal Server Error";
  let errors = err.details;

  if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON request body";
  } else if (err.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body is too large";
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid ${err.path}`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyValue || {})[0] || "field";
    message = `A record with that ${field} already exists`;
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Request validation failed";
    errors = Object.entries(err.errors || {}).map(([field, error]) => ({
      field,
      message: error.message,
    }));
  }

  if (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599) {
    statusCode = 500;
  }
  if (statusCode >= 500) {
    if (env.nodeEnv === "production") {
      message = "Internal Server Error";
      console.error("Request failed with an internal server error");
    } else {
      console.error(err);
    }
  }

  res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 ? message : message || "Request failed",
    ...(errors ? { errors } : {}),
    ...(env.nodeEnv !== "production" && statusCode >= 500
      ? { stack: err.stack }
      : {}),
  });
};