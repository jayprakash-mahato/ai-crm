import {
  deleteLeadBatch,
  reorderLeadBatch,
} from "../services/lead.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export const reorderLeads = asyncHandler(async (req, res) => {
  await reorderLeadBatch({
    ownerId: req.ownerId,
    actorId: req.user._id,
    updates: req.body.updates,
  });
  sendSuccess(res, { message: "Pipeline updated" });
});

export const bulkDeleteLeads = asyncHandler(async (req, res) => {
  const result = await deleteLeadBatch({
    ownerId: req.ownerId,
    actorId: req.user._id,
    ids: req.body.ids,
  });
  sendSuccess(res, result);
});
