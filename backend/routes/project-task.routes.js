import { Router } from "express";
import {
  addProjectTaskCommentController,
  getProjectTaskController,
  listProjectTasksController,
  updateProjectTaskStatusController,
} from "../controllers/project-task.controller.js";
import {
  requireAuth,
  requireWorkspaceMembership,
} from "../middleware/auth.middleware.js";
import {
  validateObjectIdParam,
  validateProjectTaskCommentBody,
  validateProjectTaskStatusBody,
} from "../middleware/validation.middleware.js";

const router = Router();

router.use(requireAuth, requireWorkspaceMembership);
router.get("/", listProjectTasksController);
router.get("/:id", validateObjectIdParam(), getProjectTaskController);
router.patch(
  "/:id/status",
  validateObjectIdParam(),
  validateProjectTaskStatusBody,
  updateProjectTaskStatusController,
);
router.post(
  "/:id/comments",
  validateObjectIdParam(),
  validateProjectTaskCommentBody,
  addProjectTaskCommentController,
);

export default router;
