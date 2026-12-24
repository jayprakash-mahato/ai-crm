import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

const configuredOrigin = new URL(env.clientUrl).origin;

export const requireTrustedOrigin = (req, _res, next) => {
  const origin = req.get("origin");
  if (!origin) return next();

  let requestOrigin;
  try {
    requestOrigin = new URL(origin).origin;
  } catch {
    return next(new ApiError(403, "Untrusted request origin"));
  }

  if (requestOrigin !== configuredOrigin) {
    return next(new ApiError(403, "Untrusted request origin"));
  }
  next();
};
