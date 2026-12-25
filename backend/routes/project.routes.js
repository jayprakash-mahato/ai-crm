import { Router } from "express";
import {
  getProjectController,
  listProjectsController,
} from "../controllers/project.controller.js";
import {
  requireAuth,
  requireWorkspaceMembership,
} from "../middleware/auth.middleware.js";
import { validateObjectIdParam } from "../middleware/validation.middleware.js";

const router = Router();

router.use(requireAuth, requireWorkspaceMembership);
router.get("/", listProjectsController);
router.get("/:id", validateObjectIdParam(), getProjectController);

export default router;
