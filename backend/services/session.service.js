import { createHash, randomBytes, randomUUID } from "node:crypto";
import { RefreshToken } from "../models/RefreshToken.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import {
  REFRESH_SESSION_MAX_AGE_MS,
  REFRESH_TOKEN_TTL_MS,
} from "../config/auth.js";

const REFRESH_TOKEN_PATTERN = /^[A-Za-z0-9_-]{64}$/;

const hashToken = (token) =>
  createHash("sha256").update(token, "utf8").digest("hex");

const generateRefreshToken = () => randomBytes(48).toString("base64url");

const normalizeUserAgent = (userAgent) =>
  typeof userAgent === "string" ? userAgent.slice(0, 512) : "";

const revokeFamily = (familyId, revokedAt = new Date()) =>
  RefreshToken.updateMany(
    { familyId, revokedAt: null },
    { $set: { revokedAt } },
  );

export const isValidRefreshToken = (token) =>
  typeof token === "string" && REFRESH_TOKEN_PATTERN.test(token);

export const createRefreshSession = async (user, { userAgent } = {}) => {
  const refreshToken = generateRefreshToken();
  const familyId = randomUUID();
  const now = new Date();
  const familyExpiresAt = new Date(
    now.getTime() + REFRESH_SESSION_MAX_AGE_MS,
  );
  const expiresAt = new Date(
    Math.min(now.getTime() + REFRESH_TOKEN_TTL_MS, familyExpiresAt.getTime()),
  );

  await RefreshToken.create({
    ownerId: user.role === "owner" ? user._id : user.ownerId,
    userId: user._id,
    familyId,
    tokenHash: hashToken(refreshToken),
    expiresAt,
    familyExpiresAt,
    userAgent: normalizeUserAgent(userAgent),
  });

  return { expiresAt, familyExpiresAt, familyId, refreshToken };
};

export const rotateRefreshSession = async (token, { userAgent } = {}) => {
  if (!isValidRefreshToken(token)) {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const tokenHash = hashToken(token);
  const current = await RefreshToken.findOne({ tokenHash }).select(
    "+replacedByHash",
  );
  if (!current) {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const now = new Date();
  if (current.revokedAt) {
    if (current.replacedByHash) {
      await revokeFamily(current.familyId, now);
    }
    throw new ApiError(401, "Invalid or expired refresh token");
  }
  if (current.expiresAt <= now || current.familyExpiresAt <= now) {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const user = await User.findOne({
    _id: current.userId,
    isActive: true,
  });
  const tenantOwnerId =
    user?.role === "owner" ? user._id : user?.ownerId;
  const ownerIsActive =
    tenantOwnerId?.toString() === current.ownerId.toString() &&
    (await User.exists({
      _id: current.ownerId,
      role: "owner",
      isActive: true,
    }));
  if (!user || !ownerIsActive) {
    await revokeFamily(current.familyId, now);
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const nextToken = generateRefreshToken();
  const nextHash = hashToken(nextToken);
  const expiresAt = new Date(
    Math.min(
      now.getTime() + REFRESH_TOKEN_TTL_MS,
      current.familyExpiresAt.getTime(),
    ),
  );
  const replacement = await RefreshToken.create({
    ownerId: current.ownerId,
    userId: current.userId,
    familyId: current.familyId,
    tokenHash: nextHash,
    expiresAt,
    familyExpiresAt: current.familyExpiresAt,
    userAgent: normalizeUserAgent(userAgent),
  });

  const rotated = await RefreshToken.findOneAndUpdate(
    {
      _id: current._id,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: { revokedAt: now, replacedByHash: nextHash },
    },
    { returnDocument: "after", runValidators: true },
  );
  if (!rotated) {
    await replacement.deleteOne();
    const latest = await RefreshToken.findById(current._id).select(
      "+replacedByHash",
    );
    if (latest?.revokedAt && latest.replacedByHash) {
      await revokeFamily(current.familyId, now);
    }
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  return {
    expiresAt,
    familyExpiresAt: current.familyExpiresAt,
    familyId: current.familyId,
    refreshToken: nextToken,
    user,
  };
};

export const revokeRefreshSession = async (token) => {
  if (!isValidRefreshToken(token)) return;
  const session = await RefreshToken.findOne({
    tokenHash: hashToken(token),
  });
  if (session) await revokeFamily(session.familyId);
};

export const revokeAllUserSessions = (userId) =>
  RefreshToken.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );

export const hasActiveSession = (userId, familyId) =>
  RefreshToken.exists({
    userId,
    familyId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });
