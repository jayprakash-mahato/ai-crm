import mongoose from "mongoose";
import { Activity } from "../models/Activity.js";
import { Project } from "../models/Project.js";
import {
  PROJECT_TASK_PRIORITIES,
  PROJECT_TASK_STATUSES,
  ProjectTask,
} from "../models/ProjectTask.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";

const employeeProjection =
  "name email department designation profileImage isActive";
const taskPopulate = [
  { path: "projectId", select: "name status deadline" },
  { path: "assignedTo", select: employeeProjection },
  { path: "comments.author", select: "name profileImage" },
];
const sortFields = new Set([
  "title",
  "startDate",
  "dueDate",
  "status",
  "priority",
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

const validateTaskDates = (startDate, dueDate) => {
  const start = new Date(startDate);
  const due = new Date(dueDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(due.getTime())) {
    throw new ApiError(400, "Task dates must be valid");
  }
  if (start > due) {
    throw new ApiError(400, "Task due date must be on or after start date");
  }
};

const getTaskScope = (ownerId, user, taskId) => {
  const filter = { _id: taskId, ownerId };
  if (user.role !== "owner") filter.assignedTo = user._id;
  return filter;
};

const loadScopedTask = async ({ ownerId, user, taskId }) => {
  if (!mongoose.isObjectIdOrHexString(taskId)) {
    throw new ApiError(400, "Invalid taskId");
  }
  const task = await ProjectTask.findOne(
    getTaskScope(ownerId, user, taskId),
  ).populate(taskPopulate);
  if (!task) throw new ApiError(404, "Project task not found");
  return task;
};

const validateAssignment = async ({
  ownerId,
  projectId,
  assignedTo,
}) => {
  const project = await Project.findOne({ _id: projectId, ownerId }).select(
    "_id assignedEmployees",
  );
  if (!project) throw new ApiError(404, "Project not found");

  const employee = await User.findOne({
    _id: assignedTo,
    ownerId,
    role: "user",
    isActive: true,
  }).select("_id");
  if (!employee) {
    throw new ApiError(400, "Task assignee must be an active employee in this workspace");
  }
  if (
    !project.assignedEmployees.some(
      (employeeId) => employeeId.toString() === employee._id.toString(),
    )
  ) {
    throw new ApiError(400, "Task assignee must belong to the selected project");
  }
};

const recordTaskActivity = ({
  ownerId,
  actorId,
  taskId,
  action,
  summary,
  metadata,
}) =>
  Activity.create({
    ownerId,
    actorId,
    entityType: "projectTask",
    entityId: taskId,
    action,
    summary,
    ...(metadata ? { metadata } : {}),
  });

const validateListFilters = (query) => {
  if (
    query.status !== undefined &&
    !PROJECT_TASK_STATUSES.includes(query.status)
  ) {
    throw new ApiError(400, "Invalid task status filter");
  }
  if (
    query.priority !== undefined &&
    !PROJECT_TASK_PRIORITIES.includes(query.priority)
  ) {
    throw new ApiError(400, "Invalid task priority filter");
  }
  if (
    query.projectId !== undefined &&
    !mongoose.isValidObjectId(query.projectId)
  ) {
    throw new ApiError(400, "Invalid projectId filter");
  }
  if (
    query.assignedTo !== undefined &&
    !mongoose.isValidObjectId(query.assignedTo)
  ) {
    throw new ApiError(400, "Invalid assignedTo filter");
  }
};

export const listProjectTasks = async ({ ownerId, user, query = {} }) => {
  validateListFilters(query);
  const page = parsePositiveInteger(query.page, 1, 1000000);
  const limit = parsePositiveInteger(query.limit, 50, 100);
  const filter = { ownerId };
  if (query.projectId) filter.projectId = query.projectId;
  if (query.status) filter.status = query.status;
  if (query.priority) filter.priority = query.priority;

  if (user.role === "owner") {
    if (query.assignedTo) filter.assignedTo = query.assignedTo;
  } else {
    if (
      query.assignedTo &&
      String(query.assignedTo) !== String(user._id)
    ) {
      throw new ApiError(403, "Employees can only view their assigned tasks");
    }
    filter.assignedTo = user._id;
  }

  if (query.q !== undefined) {
    if (
      typeof query.q !== "string" ||
      !query.q.trim() ||
      query.q.length > 100
    ) {
      throw new ApiError(400, "Search query must contain 1 to 100 characters");
    }
    const search = { $regex: escapeRegex(query.q.trim()), $options: "i" };
    filter.$or = [{ title: search }, { description: search }];
  }

  const sortBy = query.sortBy || "dueDate";
  if (!sortFields.has(sortBy)) throw new ApiError(400, "Invalid task sort field");
  const sortOrder = query.sortOrder || "asc";
  if (sortOrder !== "asc" && sortOrder !== "desc") {
    throw new ApiError(400, "sortOrder must be asc or desc");
  }
  const sort = { [sortBy]: sortOrder === "asc" ? 1 : -1 };

  const [tasks, total] = await Promise.all([
    ProjectTask.find(filter)
      .populate(taskPopulate)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit),
    ProjectTask.countDocuments(filter),
  ]);
  return {
    tasks,
    count: tasks.length,
    total,
    page,
    pages: Math.ceil(total / limit),
  };
};

export const getProjectTask = ({ ownerId, user, taskId }) =>
  loadScopedTask({ ownerId, user, taskId });

export const createProjectTask = async ({ ownerId, actorId, input }) => {
  validateTaskDates(input.startDate, input.dueDate);
  await validateAssignment({
    ownerId,
    projectId: input.projectId,
    assignedTo: input.assignedTo,
  });
  const task = await ProjectTask.create({
    ...input,
    ownerId,
    createdBy: actorId,
    updatedBy: actorId,
  });
  await recordTaskActivity({
    ownerId,
    actorId,
    taskId: task._id,
    action: "created",
    summary: "Project task created",
  });
  return task.populate(taskPopulate);
};

export const updateProjectTask = async ({
  ownerId,
  actorId,
  taskId,
  updates,
}) => {
  if (!mongoose.isObjectIdOrHexString(taskId)) {
    throw new ApiError(400, "Invalid taskId");
  }
  const task = await ProjectTask.findOne({ _id: taskId, ownerId });
  if (!task) throw new ApiError(404, "Project task not found");
  const projectId = updates.projectId ?? task.projectId;
  const assignedTo = updates.assignedTo ?? task.assignedTo;
  const startDate = updates.startDate ?? task.startDate;
  const dueDate = updates.dueDate ?? task.dueDate;
  validateTaskDates(startDate, dueDate);
  await validateAssignment({ ownerId, projectId, assignedTo });

  Object.assign(task, updates, { updatedBy: actorId });
  await task.save();
  await recordTaskActivity({
    ownerId,
    actorId,
    taskId: task._id,
    action: "updated",
    summary: "Project task updated",
    metadata: { changedFields: Object.keys(updates) },
  });
  return task.populate(taskPopulate);
};

export const deleteProjectTask = async ({ ownerId, actorId, taskId }) => {
  if (!mongoose.isObjectIdOrHexString(taskId)) {
    throw new ApiError(400, "Invalid taskId");
  }
  const task = await ProjectTask.findOne({ _id: taskId, ownerId });
  if (!task) throw new ApiError(404, "Project task not found");
  await task.deleteOne();
  await recordTaskActivity({
    ownerId,
    actorId,
    taskId: task._id,
    action: "deleted",
    summary: "Project task deleted",
  });
  return { message: "Project task deleted" };
};

export const updateProjectTaskStatus = async ({
  ownerId,
  actorId,
  user,
  taskId,
  status,
}) => {
  const task = await ProjectTask.findOne(
    getTaskScope(ownerId, user, taskId),
  );
  if (!task) throw new ApiError(404, "Project task not found");
  const previousStatus = task.status;
  task.status = status;
  task.updatedBy = actorId;
  await task.save();
  await recordTaskActivity({
    ownerId,
    actorId,
    taskId: task._id,
    action: "status_changed",
    summary: "Project task status changed",
    metadata: { from: previousStatus, to: status },
  });
  return task.populate(taskPopulate);
};

export const addProjectTaskComment = async ({
  ownerId,
  actorId,
  user,
  taskId,
  content,
}) => {
  const task = await ProjectTask.findOne(
    getTaskScope(ownerId, user, taskId),
  );
  if (!task) throw new ApiError(404, "Project task not found");
  task.comments.push({ author: actorId, content });
  const comment = task.comments[task.comments.length - 1];
  task.updatedBy = actorId;
  await task.save();
  await recordTaskActivity({
    ownerId,
    actorId,
    taskId: task._id,
    action: "commented",
    summary: "Project task comment added",
  });
  await task.populate(taskPopulate);
  return task.comments.id(comment._id);
};
