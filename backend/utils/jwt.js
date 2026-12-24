import jwt from "jsonwebtoken";
import { ACCESS_TOKEN_TTL } from "../config/auth.js";
import { requireJwtSecret } from "../config/env.js";

const JWT_ISSUER = "ttp-crm-api";
const JWT_AUDIENCE = "ttp-crm-client";

export const createAccessToken = (userId, sessionId) =>
  jwt.sign({ sid: sessionId }, requireJwtSecret(), {
    algorithm: "HS256",
    subject: userId.toString(),
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: ACCESS_TOKEN_TTL,
  });

export const verifyAccessToken = (token) =>
  jwt.verify(token, requireJwtSecret(), {
    algorithms: ["HS256"],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
