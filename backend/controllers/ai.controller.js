import { generateStructuredJson } from "../services/gemini.service.js";
import { generateLeadEmail } from "../services/email-generation.service.js";
import { generateLeadSummary } from "../services/lead-summary.service.js";
import { generateSalesInsights } from "../services/sales-insights.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export const generateStructured = asyncHandler(async (req, res) => {
  const result = await generateStructuredJson(req.body);
  sendSuccess(res, { result });
});

export const createLeadSummary = asyncHandler(async (req, res) => {
  const summary = await generateLeadSummary({
    ownerId: req.ownerId,
    leadId: req.body.leadId,
  });
  sendSuccess(res, summary);
});

export const createLeadEmail = asyncHandler(async (req, res) => {
  const email = await generateLeadEmail({
    ...req.body,
    ownerId: req.ownerId,
  });
  sendSuccess(res, email);
});

export const createSalesInsights = asyncHandler(async (req, res) => {
  const insights = await generateSalesInsights(req.ownerId);
  sendSuccess(res, { insights });
});
