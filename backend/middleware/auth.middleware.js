import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { loadAuthenticatedUser } from "../services/auth.service.js";
import { User } from "../models/User.js";

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const authorization = req.get("authorization");
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    throw new ApiError(401, "Authentication required");
  }

  let payload;
  try {
    payload = verifyAccessToken(match[1]);
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError" ||
      error.name === "NotBeforeError"
    ) {
      throw new ApiError(401, "Invalid or expired token");
    }
    throw error;
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    typeof payload.sub !== "string" ||
    !mongoose.isValidObjectId(payload.sub) ||
    typeof payload.sid !== "string"
  ) {
    throw new ApiError(401, "Invalid or expired token");
  }

  const authenticated = await loadAuthenticatedUser(payload.sub, payload.sid);
  req.user = authenticated.user;
  next();
});

export const requireWorkspaceMembership = asyncHandler(
  async (req, _res, next) => {
    const user = req.user;
    const ownerId =
      user?.role === "owner"
        ? user._id
        : user?.role === "user"
          ? user.ownerId
          : null;

    if (!ownerId) {
      throw new ApiError(403, "Workspace membership required");
    }

    const owner = await User.findOne({
      _id: ownerId,
      role: "owner",
      isActive: true,
    }).select("_id");
    if (!owner) {
      throw new ApiError(403, "Workspace membership required");
    }

    if (
      user.role === "user" &&
      !(await User.exists({
        _id: user._id,
        ownerId: owner._id,
        role: "user",
        isActive: true,
      }))
    ) {
      throw new ApiError(403, "Workspace membership required");
    }

    req.ownerId = owner._id;
    next();
  },
);

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user?.role)) {
    const message =
      roles.length === 1 && roles[0] === "owner"
        ? "Owner access required"
        : "Insufficient permissions";
    return next(new ApiError(403, message));
  }
  next();
};

export const requireOwner = requireRole("owner");
export const requireAdmin = requireOwner;
