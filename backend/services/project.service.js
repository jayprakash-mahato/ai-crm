import mongoose from "mongoose";
import { Activity } from "../models/Activity.js";
import { Project } from "../models/Project.js";
import { ProjectTask } from "../models/ProjectTask.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";

const employeeProjection =
  "name email department designation profileImage isActive";
const projectPopulate = {
  path: "assignedEmployees",
  select: employeeProjection,
};
const sortFields = new Set([
  "name",
  "startDate",
  "deadline",
  "priority",
  "status",
  "createdAt",
  "updatedAt",
]);

const parsePositiveInteger = (value, fallback, maximum) => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ApiError(400, "Pagination values must be positive integers");
  }
  return Math.min(parsed, maximum);
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const employeeIds = (ids) => ids.map((id) => String(id));

const validateAssignedEmployees = async (ownerId, ids) => {
  if (!ids?.length) return;
  const uniqueIds = employeeIds(ids);
  if (new Set(uniqueIds).size !== uniqueIds.length) {
    throw new ApiError(400, "Employee ids must be unique");
  }
  const validCount = await User.countDocuments({
    _id: { $in: ids },
    ownerId,
    role: "user",
    isActive: true,
  });
  if (validCount !== uniqueIds.length) {
    throw new ApiError(400, "Projects can only include active employees in this workspace");
  }
};

const validateProjectDates = (startDate, deadline) => {
  const start = new Date(startDate);
  const end = new Date(deadline);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new ApiError(400, "Project dates must be valid");
  }
  if (start > end) {
    throw new ApiError(400, "Project deadline must be on or after start date");
  }
};

const validateSort = (query) => {
  const sortBy = query.sortBy || "deadline";
  if (!sortFields.has(sortBy)) throw new ApiError(400, "Invalid project sort field");
  const sortOrder = query.sortOrder || "asc";
  if (sortOrder !== "asc" && sortOrder !== "desc") {
    throw new ApiError(400, "sortOrder must be asc or desc");
  }
  return { [sortBy]: sortOrder === "asc" ? 1 : -1 };
};

const logProjectActivity = async ({
  ownerId,
  actorId,
  projectId,
  action,
  summary,
  metadata,
}) =>
  Activity.create({
    ownerId,
    actorId,
    entityType: "project",
    entityId: projectId,
    action,
    summary,
    ...(metadata ? { metadata } : {}),
  });

export const listProjects = async ({ ownerId, user, query = {} }) => {
  const page = parsePositiveInteger(query.page, 1, 1000000);
  const limit = parsePositiveInteger(query.limit, 50, 100);
  const filter = { ownerId };
  if (user.role !== "owner") filter.assignedEmployees = user._id;

  if (query.q !== undefined) {
    if (
      typeof query.q !== "string" ||
      !query.q.trim() ||
      query.q.length > 100
    ) {
      throw new ApiError(400, "Search query must contain 1 to 100 characters");
    }
    filter.name = { $regex: escapeRegex(query.q.trim()), $options: "i" };
  }
  if (query.status !== undefined) {
    if (!["Planning", "Active", "Completed", "On Hold"].includes(query.status)) {
      throw new ApiError(400, "Invalid project status filter");
    }
    filter.status = query.status;
  }
  if (query.priority !== undefined) {
    if (!["Low", "Medium", "High"].includes(query.priority)) {
      throw new ApiError(400, "Invalid project priority filter");
    }
    filter.priority = query.priority;
  }

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .populate(projectPopulate)
      .sort(validateSort(query))
      .skip((page - 1) * limit)
      .limit(limit),
    Project.countDocuments(filter),
  ]);
  return {
    projects,
    count: projects.length,
    total,
    page,
    pages: Math.ceil(total / limit),
  };
};

export const getProject = async ({ ownerId, user, projectId }) => {
  if (!mongoose.isObjectIdOrHexString(projectId)) {
    throw new ApiError(400, "Invalid projectId");
  }
  const filter = { _id: projectId, ownerId };
  if (user.role !== "owner") filter.assignedEmployees = user._id;
  const project = await Project.findOne(filter).populate(projectPopulate);
  if (!project) throw new ApiError(404, "Project not found");
  return project;
};

export const createProject = async ({ ownerId, actorId, input }) => {
  validateProjectDates(input.startDate, input.deadline);
  await validateAssignedEmployees(ownerId, input.assignedEmployees || []);
  const project = await Project.create({
    ...input,
    assignedEmployees: input.assignedEmployees || [],
    ownerId,
    createdBy: actorId,
    updatedBy: actorId,
  });
  await logProjectActivity({
    ownerId,
    actorId,
    projectId: project._id,
    action: "created",
    summary: "Project created",
  });
  return project.populate(projectPopulate);
};

export const updateProject = async ({
  ownerId,
  actorId,
  projectId,
  updates,
}) => {
  const project = await Project.findOne({ _id: projectId, ownerId });
  if (!project) throw new ApiError(404, "Project not found");

  const startDate = updates.startDate ?? project.startDate;
  const deadline = updates.deadline ?? project.deadline;
  validateProjectDates(startDate, deadline);

  if (updates.assignedEmployees !== undefined) {
    await validateAssignedEmployees(ownerId, updates.assignedEmployees);
    const remaining = new Set(employeeIds(updates.assignedEmployees));
    const removed = employeeIds(project.assignedEmployees).filter(
      (id) => !remaining.has(id),
    );
    if (
      removed.length > 0 &&
      (await ProjectTask.exists({
        ownerId,
        projectId: project._id,
        assignedTo: { $in: removed },
      }))
    ) {
      throw new ApiError(
        409,
        "Reassign or remove this employee's project tasks before removing them from the project",
      );
    }
  }

  Object.assign(project, updates, { updatedBy: actorId });
  await project.save();
  await logProjectActivity({
    ownerId,
    actorId,
    projectId: project._id,
    action: "updated",
    summary: "Project updated",
    metadata: { changedFields: Object.keys(updates) },
  });
  return project.populate(projectPopulate);
};

export const deleteProject = async ({ ownerId, actorId, projectId }) => {
  const project = await Project.findOne({ _id: projectId, ownerId });
  if (!project) throw new ApiError(404, "Project not found");
  if (await ProjectTask.exists({ ownerId, projectId: project._id })) {
    throw new ApiError(409, "Delete or reassign this project's tasks first");
  }
  await project.deleteOne();
  await logProjectActivity({
    ownerId,
    actorId,
    projectId: project._id,
    action: "deleted",
    summary: "Project deleted",
  });
  return { message: "Project deleted" };
};
