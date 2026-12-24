import { Router } from "express";
import { getOverview } from "../controllers/analytics.controller.js";
import {
  requireAuth,
  requireOwner,
  requireWorkspaceMembership,
} from "../middleware/auth.middleware.js";

const router = Router();

router.get(
  "/overview",
  requireAuth,
  requireWorkspaceMembership,
  requireOwner,
  getOverview,
);

export default router;
