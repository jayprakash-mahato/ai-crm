import { Router } from "express";
import { leadController } from "../controllers/resource.controllers.js";
import { exportLeadsCsv } from "../controllers/lead-export.controller.js";
import {
  bulkDeleteLeads,
  reorderLeads,
} from "../controllers/lead.controller.js";
import {
  requireAuth,
  requireOwner,
  requireWorkspaceMembership,
} from "../middleware/auth.middleware.js";
import {
  validateLeadReorderBody,
  validateLeadBulkDeleteBody,
  validateObjectIdParam,
} from "../middleware/validation.middleware.js";
import { normalizeLeadBody } from "../utils/leadFields.js";

const router = Router();

router.use(requireAuth, requireWorkspaceMembership);
router.patch("/reorder", validateLeadReorderBody, reorderLeads);
router.post(
  "/bulk-delete",
  requireOwner,
  validateLeadBulkDeleteBody,
  bulkDeleteLeads,
);
router.get("/export", exportLeadsCsv);
router.get("/", leadController.list);
router.post(
  "/",
  normalizeLeadBody,
  leadController.validateCreate,
  leadController.create,
);
router.get("/:id", validateObjectIdParam(), leadController.get);
router.patch(
  "/:id",
  validateObjectIdParam(),
  normalizeLeadBody,
  leadController.validateUpdate,
  leadController.update,
);
router.delete(
  "/:id",
  requireOwner,
  validateObjectIdParam(),
  leadController.remove,
);

export default router;
