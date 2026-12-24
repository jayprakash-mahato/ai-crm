import "dotenv/config";

const port = Number(process.env.PORT || 8000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port");
}

const refreshTokenSameSite = (
  process.env.REFRESH_TOKEN_SAME_SITE || "strict"
).toLowerCase();
if (!["strict", "lax", "none"].includes(refreshTokenSameSite)) {
  throw new Error("REFRESH_TOKEN_SAME_SITE must be strict, lax, or none");
}

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || "development",
  port,
  clientUrl: process.env.CLIENT_URL || "http://localhost:5173",
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  refreshTokenSameSite,
  confirmTenantMigration: process.env.CONFIRM_TENANT_MIGRATION,
  migrationOwnerEmail: process.env.MIGRATION_OWNER_EMAIL,
});

export const requireJwtSecret = () => {
  if (!env.jwtSecret || Buffer.byteLength(env.jwtSecret, "utf8") < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 bytes");
  }
  return env.jwtSecret;
};

export const validateEnvironment = () => {
  if (!env.mongoUri) {
    throw new Error("MONGO_URI must be configured");
  }
  requireJwtSecret();
  if (env.refreshTokenSameSite === "none" && env.nodeEnv !== "production") {
    throw new Error("REFRESH_TOKEN_SAME_SITE=none requires production mode");
  }
};
