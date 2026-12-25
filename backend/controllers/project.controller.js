import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from "../services/project.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export const listProjectsController = asyncHandler(async (req, res) => {
  sendSuccess(
    res,
    await listProjects({
      ownerId: req.ownerId,
      user: req.user,
      query: req.query,
    }),
  );
});

export const getProjectController = asyncHandler(async (req, res) => {
  const project = await getProject({
    ownerId: req.ownerId,
    user: req.user,
    projectId: req.params.id,
  });
  sendSuccess(res, { project });
});

export const createProjectController = asyncHandler(async (req, res) => {
  const project = await createProject({
    ownerId: req.ownerId,
    actorId: req.user._id,
    input: req.body,
  });
  sendSuccess(res, { project }, 201);
});

export const updateProjectController = asyncHandler(async (req, res) => {
  const project = await updateProject({
    ownerId: req.ownerId,
    actorId: req.user._id,
    projectId: req.params.id,
    updates: req.body,
  });
  sendSuccess(res, { project });
});

export const deleteProjectController = asyncHandler(async (req, res) => {
  const result = await deleteProject({
    ownerId: req.ownerId,
    actorId: req.user._id,
    projectId: req.params.id,
  });
  sendSuccess(res, result);
});
