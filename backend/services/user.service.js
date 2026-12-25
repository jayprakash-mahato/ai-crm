import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { recordActivity } from "./activity.service.js";

export const listTenantUsers = (ownerId) =>
  User.find({ ownerId })
    .select("name email role company avatar isActive lastLoginAt createdAt")
    .sort({ createdAt: 1 });

export const listAssignableUsers = (ownerId) =>
  User.find({ ownerId, isActive: true })
    .select("name email role")
    .sort({ name: 1 });

export const createTenantUser = async ({
  ownerId,
  actorId,
  name,
  email,
  password,
  company,
}) => {
  const user = await User.create({
    ownerId,
    createdBy: actorId,
    role: "user",
    name,
    email: email.trim().toLowerCase(),
    password,
    company,
  });
  await recordActivity({
    ownerId,
    actorId,
    entityType: "user",
    entityId: user._id,
    action: "created",
    summary: "User created",
  });
  return user;
};

export const updateTenantUser = async ({
  ownerId,
  actorId,
  userId,
  updates,
}) => {
  const user = await User.findOne({ _id: userId, ownerId, role: "user" });
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  Object.assign(user, updates);
  await user.save();
  await recordActivity({
    ownerId,
    actorId,
    entityType: "user",
    entityId: user._id,
    action: "updated",
    summary: "User updated",
    metadata: { changedFields: Object.keys(updates) },
  });
  return user;
};
