import { Router } from "express";
import {
  createUser,
  listAssignees,
  listUsers,
  updateUser,
} from "../controllers/users.controller.js";
import {
  requireAuth,
  requireOwner,
  requireWorkspaceMembership,
} from "../middleware/auth.middleware.js";
import {
  validateCreateUserBody,
  validateObjectIdParam,
  validateUpdateUserBody,
} from "../middleware/validation.middleware.js";

const router = Router();

router.use(requireAuth, requireWorkspaceMembership);
router.get("/assignees", listAssignees);
router.use(requireOwner);
router.get("/", listUsers);
router.post("/", validateCreateUserBody, createUser);
router.patch(
  "/:id",
  validateObjectIdParam(),
  validateUpdateUserBody,
  updateUser,
);

export default router;
