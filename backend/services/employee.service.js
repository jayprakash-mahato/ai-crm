import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { recordActivity } from "./activity.service.js";

const employeeFields =
  "name email role department designation profileImage company isActive createdBy lastLoginAt createdAt updatedAt";

const parsePagination = (value, fallback, maximum) => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ApiError(400, "Pagination values must be positive integers");
  }
  return Math.min(parsed, maximum);
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const findEmployee = async (ownerId, employeeId) => {
  const employee = await User.findOne({
    _id: employeeId,
    ownerId,
    role: "user",
  }).select(employeeFields);
  if (!employee) throw new ApiError(404, "Employee not found");
  return employee;
};

export const listEmployees = async (ownerId, query = {}) => {
  const page = parsePagination(query.page, 1, 1000000);
  const limit = parsePagination(query.limit, 50, 100);
  const filter = { ownerId, role: "user" };

  if (query.q !== undefined) {
    if (
      typeof query.q !== "string" ||
      !query.q.trim() ||
      query.q.length > 100
    ) {
      throw new ApiError(400, "Search query must contain 1 to 100 characters");
    }
    const search = escapeRegex(query.q.trim());
    filter.$or = ["name", "email", "department", "designation"].map(
      (field) => ({ [field]: { $regex: search, $options: "i" } }),
    );
  }
  if (query.isActive !== undefined) {
    if (query.isActive !== "true" && query.isActive !== "false") {
      throw new ApiError(400, "isActive must be true or false");
    }
    filter.isActive = query.isActive === "true";
  }

  const [employees, total] = await Promise.all([
    User.find(filter)
      .select(employeeFields)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);
  return {
    employees,
    count: employees.length,
    total,
    page,
    pages: Math.ceil(total / limit),
  };
};

export const getEmployee = (ownerId, employeeId) =>
  findEmployee(ownerId, employeeId);

export const createEmployee = async ({
  ownerId,
  actorId,
  name,
  email,
  password,
  department,
  designation,
  profileImage = "",
}) => {
  const normalizedEmail = email.trim().toLowerCase();
  if (await User.exists({ email: normalizedEmail })) {
    throw new ApiError(409, "An account with that email already exists");
  }
  const employee = await User.create({
    ownerId,
    createdBy: actorId,
    role: "user",
    name,
    email: normalizedEmail,
    password,
    department,
    designation,
    profileImage,
  });
  await recordActivity({
    ownerId,
    actorId,
    entityType: "user",
    entityId: employee._id,
    action: "created",
    summary: "Employee created",
  });
  return employee;
};

export const updateEmployee = async ({
  ownerId,
  actorId,
  employeeId,
  updates,
}) => {
  const employee = await findEmployee(ownerId, employeeId);
  if (updates.email) updates.email = updates.email.trim().toLowerCase();
  Object.assign(employee, updates);
  await employee.save();
  await recordActivity({
    ownerId,
    actorId,
    entityType: "user",
    entityId: employee._id,
    action: "updated",
    summary: "Employee details updated",
    metadata: { changedFields: Object.keys(updates) },
  });
  return employee;
};

export const updateEmployeeStatus = async ({
  ownerId,
  actorId,
  employeeId,
  isActive,
}) => {
  const employee = await findEmployee(ownerId, employeeId);
  employee.isActive = isActive;
  await employee.save();
  await recordActivity({
    ownerId,
    actorId,
    entityType: "user",
    entityId: employee._id,
    action: "status_changed",
    summary: isActive ? "Employee activated" : "Employee deactivated",
    metadata: { isActive },
  });
  return employee;
};
