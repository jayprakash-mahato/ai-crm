import { Router } from "express";
import { getContactSummary } from "../controllers/contact-summary.controller.js";
import { contactController } from "../controllers/resource.controllers.js";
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
  getContactSummary,
);
router.use(createResourceRouter(contactController));

export default router;
