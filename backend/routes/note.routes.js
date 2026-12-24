import { Router } from "express";
import { getNoteSummary } from "../controllers/note-summary.controller.js";
import { noteController } from "../controllers/resource.controllers.js";
import {
  requireAuth,
  requireWorkspaceMembership,
} from "../middleware/auth.middleware.js";
import { createResourceRouter } from "./resource.routes.js";

const router = Router();

router.get(
  "/summary",
  requireAuth,
  requireWorkspaceMembership,
  getNoteSummary,
);
router.use(createResourceRouter(noteController));

export default router;
