import { getTenantOverview } from "../services/analytics.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export const getOverview = asyncHandler(async (req, res) => {
  const overview = await getTenantOverview(req.ownerId, req.query);
  sendSuccess(res, overview);
});
