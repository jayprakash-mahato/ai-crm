import { Router } from "express";
import {
  createProjectController,
  deleteProjectController,
  updateProjectController,
} from "../controllers/project.controller.js";
import {
  createProjectTaskController,
  deleteProjectTaskController,
  updateProjectTaskController,
} from "../controllers/project-task.controller.js";
import {
  createEmployeeController,
  getEmployeeController,
  listEmployeesController,
  updateEmployeeController,
  updateEmployeeStatusController,
} from "../controllers/employee.controller.js";
import {
  requireAdmin,
  requireAuth,
  requireWorkspaceMembership,
} from "../middleware/auth.middleware.js";
import {
  validateCreateEmployeeBody,
  validateEmployeeStatusBody,
  validateCreateProjectBody,
  validateObjectIdParam,
  validateProjectDateRange,
  validateCreateProjectTaskBody,
  validateProjectTaskDateRange,
  validateUpdateProjectBody,
  validateUpdateProjectTaskBody,
  validateUpdateEmployeeBody,
} from "../middleware/validation.middleware.js";

const router = Router();

router.use(requireAuth, requireWorkspaceMembership, requireAdmin);

router.get("/employees", listEmployeesController);
router.post("/employees", validateCreateEmployeeBody, createEmployeeController);
router.get(
  "/employees/:id",
  validateObjectIdParam(),
  getEmployeeController,
);
router.put(
  "/employees/:id",
  validateObjectIdParam(),
  validateUpdateEmployeeBody,
  updateEmployeeController,
);
router.patch(
  "/employees/:id/status",
  validateObjectIdParam(),
  validateEmployeeStatusBody,
  updateEmployeeStatusController,
);
router.post(
  "/projects",
  validateCreateProjectBody,
  validateProjectDateRange,
  createProjectController,
);
router.put(
  "/projects/:id",
  validateObjectIdParam(),
  validateUpdateProjectBody,
  validateProjectDateRange,
  updateProjectController,
);
router.delete(
  "/projects/:id",
  validateObjectIdParam(),
  deleteProjectController,
);
router.post(
  "/project-tasks",
  validateCreateProjectTaskBody,
  validateProjectTaskDateRange,
  createProjectTaskController,
);
router.put(
  "/project-tasks/:id",
  validateObjectIdParam(),
  validateUpdateProjectTaskBody,
  validateProjectTaskDateRange,
  updateProjectTaskController,
);
router.delete(
  "/project-tasks/:id",
  validateObjectIdParam(),
  deleteProjectTaskController,
);

export default router;
