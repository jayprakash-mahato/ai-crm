import { env } from "../config/env.js";
import {
  REFRESH_TOKEN_COOKIE,
} from "../config/auth.js";

const cookieOptions = () => ({
  httpOnly: true,
  secure:
    env.nodeEnv === "production" || env.refreshTokenSameSite === "none",
  sameSite: env.refreshTokenSameSite,
  path: "/api/auth",
});

export const readRefreshTokenCookie = (req) => {
  const header = req.get("cookie");
  if (!header) return undefined;

  const matches = header
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${REFRESH_TOKEN_COOKIE}=`));
  if (matches.length !== 1) return undefined;

  return matches[0].slice(REFRESH_TOKEN_COOKIE.length + 1);
};

export const setRefreshTokenCookie = (res, token, expiresAt) =>
  res.cookie(REFRESH_TOKEN_COOKIE, token, {
    ...cookieOptions(),
    maxAge: Math.max(0, expiresAt.getTime() - Date.now()),
  });

export const clearRefreshTokenCookie = (res) =>
  res.clearCookie(REFRESH_TOKEN_COOKIE, cookieOptions());
