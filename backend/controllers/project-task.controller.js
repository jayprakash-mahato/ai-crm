import {
  addProjectTaskComment,
  createProjectTask,
  deleteProjectTask,
  getProjectTask,
  listProjectTasks,
  updateProjectTask,
  updateProjectTaskStatus,
} from "../services/project-task.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export const listProjectTasksController = asyncHandler(async (req, res) => {
  sendSuccess(
    res,
    await listProjectTasks({
      ownerId: req.ownerId,
      user: req.user,
      query: req.query,
    }),
  );
});

export const getProjectTaskController = asyncHandler(async (req, res) => {
  const task = await getProjectTask({
    ownerId: req.ownerId,
    user: req.user,
    taskId: req.params.id,
  });
  sendSuccess(res, { task });
});

export const createProjectTaskController = asyncHandler(async (req, res) => {
  const task = await createProjectTask({
    ownerId: req.ownerId,
    actorId: req.user._id,
    input: req.body,
  });
  sendSuccess(res, { task }, 201);
});

export const updateProjectTaskController = asyncHandler(async (req, res) => {
  const task = await updateProjectTask({
    ownerId: req.ownerId,
    actorId: req.user._id,
    taskId: req.params.id,
    updates: req.body,
  });
  sendSuccess(res, { task });
});

export const deleteProjectTaskController = asyncHandler(async (req, res) => {
  const result = await deleteProjectTask({
    ownerId: req.ownerId,
    actorId: req.user._id,
    taskId: req.params.id,
  });
  sendSuccess(res, result);
});

export const updateProjectTaskStatusController = asyncHandler(
  async (req, res) => {
    const task = await updateProjectTaskStatus({
      ownerId: req.ownerId,
      actorId: req.user._id,
      user: req.user,
      taskId: req.params.id,
      status: req.body.status,
    });
    sendSuccess(res, { task });
  },
);

export const addProjectTaskCommentController = asyncHandler(
  async (req, res) => {
    const comment = await addProjectTaskComment({
      ownerId: req.ownerId,
      actorId: req.user._id,
      user: req.user,
      taskId: req.params.id,
      content: req.body.content,
    });
    sendSuccess(res, { comment }, 201);
  },
);
