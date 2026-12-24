import {
  createTenantUser,
  listAssignableUsers,
  listTenantUsers,
  updateTenantUser,
} from "../services/user.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export const listUsers = asyncHandler(async (req, res) => {
  const users = await listTenantUsers(req.ownerId);
  sendSuccess(res, { count: users.length, users });
});

export const listAssignees = asyncHandler(async (req, res) => {
  const users = await listAssignableUsers(req.ownerId);
  sendSuccess(res, { count: users.length, users });
});

export const createUser = asyncHandler(async (req, res) => {
  const user = await createTenantUser({
    ownerId: req.ownerId,
    actorId: req.user._id,
    name: req.body.name,
    email: req.body.email,
    password: req.body.password,
    company: req.body.company ?? req.user.company,
  });
  sendSuccess(res, { user }, 201);
});

export const updateUser = asyncHandler(async (req, res) => {
  const user = await updateTenantUser({
    ownerId: req.ownerId,
    actorId: req.user._id,
    userId: req.params.id,
    updates: req.body,
  });
  sendSuccess(res, { user });
});
