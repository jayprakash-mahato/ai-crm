import { authenticateUser } from "../services/auth.service.js";
import {
  createRefreshSession,
  revokeAllUserSessions,
  revokeRefreshSession,
  rotateRefreshSession,
} from "../services/session.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { createAccessToken } from "../utils/jwt.js";
import {
  clearRefreshTokenCookie,
  readRefreshTokenCookie,
  setRefreshTokenCookie,
} from "../utils/authCookies.js";

const sendSessionResponse = async (req, res, user, statusCode = 200) => {
  const session = await createRefreshSession(user, {
    userAgent: req.get("user-agent"),
  });
  setRefreshTokenCookie(res, session.refreshToken, session.expiresAt);
  sendSuccess(
    res,
    {
      token: createAccessToken(user._id, session.familyId),
      user,
    },
    statusCode,
  );
};

export const register = asyncHandler(async (req, res) => {
  throw new ApiError(
    403,
    "Public registration is disabled. Ask an administrator to provision your account.",
  );
});

export const login = asyncHandler(async (req, res) => {
  const user = await authenticateUser(req.body);
  await sendSessionResponse(req, res, user);
});

export const refresh = asyncHandler(async (req, res) => {
  try {
    const session = await rotateRefreshSession(readRefreshTokenCookie(req), {
      userAgent: req.get("user-agent"),
    });
    setRefreshTokenCookie(res, session.refreshToken, session.expiresAt);
    sendSuccess(res, {
      token: createAccessToken(session.user._id, session.familyId),
      user: session.user,
    });
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 401) {
      clearRefreshTokenCookie(res);
    }
    throw error;
  }
});

export const logout = asyncHandler(async (req, res) => {
  await revokeRefreshSession(readRefreshTokenCookie(req));
  clearRefreshTokenCookie(res);
  sendSuccess(res, { message: "Logged out" });
});

export const logoutAll = asyncHandler(async (req, res) => {
  await revokeAllUserSessions(req.user._id);
  clearRefreshTokenCookie(res);
  sendSuccess(res, { message: "Logged out from all sessions" });
});

export const getCurrentUser = asyncHandler(async (req, res) => {
  sendSuccess(res, { user: req.user });
});
