import { Router } from "express";
import {
  requireAuth,
  requireOwner,
  requireWorkspaceMembership,
} from "../middleware/auth.middleware.js";
import { validateObjectIdParam } from "../middleware/validation.middleware.js";

export const createResourceRouter = (controller, { ownerOnly = false } = {}) => {
  const router = Router();
  router.use(requireAuth, requireWorkspaceMembership);
  if (ownerOnly) router.use(requireOwner);
  router.get("/", controller.list);
  router.post("/", controller.validateCreate, controller.create);
  router.get("/:id", validateObjectIdParam(), controller.get);
  router.patch(
    "/:id",
    validateObjectIdParam(),
    controller.validateUpdate,
    controller.update,
  );
  router.delete(
    "/:id",
    requireOwner,
    validateObjectIdParam(),
    controller.remove,
  );
  return router;
};

export const createReadOnlyResourceRouter = (controller) => {
  const router = Router();
  router.use(requireAuth, requireWorkspaceMembership);
  router.get("/", controller.list);
  router.get("/:id", validateObjectIdParam(), controller.get);
  return router;
};
