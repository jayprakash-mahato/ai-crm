import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { hasActiveSession } from "./session.service.js";

export const registerAccount = async ({ name, email, password, company }) => {
  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await User.exists({ email: normalizedEmail });
  if (existingUser) {
    throw new ApiError(409, "An account with that email already exists");
  }

  return User.create({
    name,
    email: normalizedEmail,
    password,
    ...(typeof company === "string" ? { company } : {}),
  });
};

export const authenticateUser = async ({ email, password }) => {
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select(
    "+password",
  );
  if (!user || !user.isActive || !(await user.matchPassword(password))) {
    throw new ApiError(401, "Invalid email or password");
  }

  user.lastLoginAt = new Date();
  await user.save();
  return user;
};

export const loadAuthenticatedUser = async (userId, sessionId) => {
  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw new ApiError(401, "Invalid or expired token");
  }
  if (!(await hasActiveSession(user._id, sessionId))) {
    throw new ApiError(401, "Invalid or revoked session");
  }

  return { user };
};
