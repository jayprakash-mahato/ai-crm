import {
  createEmployee,
  getEmployee,
  listEmployees,
  updateEmployee,
  updateEmployeeStatus,
} from "../services/employee.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export const createEmployeeController = asyncHandler(async (req, res) => {
  const employee = await createEmployee({
    ...req.body,
    ownerId: req.ownerId,
    actorId: req.user._id,
  });
  sendSuccess(res, { employee }, 201);
});

export const listEmployeesController = asyncHandler(async (req, res) => {
  sendSuccess(res, await listEmployees(req.ownerId, req.query));
});

export const getEmployeeController = asyncHandler(async (req, res) => {
  const employee = await getEmployee(req.ownerId, req.params.id);
  sendSuccess(res, { employee });
});

export const updateEmployeeController = asyncHandler(async (req, res) => {
  const employee = await updateEmployee({
    ownerId: req.ownerId,
    actorId: req.user._id,
    employeeId: req.params.id,
    updates: req.body,
  });
  sendSuccess(res, { employee });
});

export const updateEmployeeStatusController = asyncHandler(
  async (req, res) => {
    const employee = await updateEmployeeStatus({
      ownerId: req.ownerId,
      actorId: req.user._id,
      employeeId: req.params.id,
      isActive: req.body.isActive,
    });
    sendSuccess(res, { employee });
  },
);
