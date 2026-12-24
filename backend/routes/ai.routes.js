import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  createLeadEmail,
  createLeadSummary,
  createSalesInsights,
  generateStructured,
} from "../controllers/ai.controller.js";
import {
  EMAIL_PURPOSES,
  EMAIL_TONES,
} from "../services/email-generation.service.js";
import {
  requireAuth,
  requireWorkspaceMembership,
} from "../middleware/auth.middleware.js";
import { validateBody } from "../middleware/validation.middleware.js";

const router = Router();
const aiLimitMessage = {
  success: false,
  message: "Too many AI requests. Please try again later.",
};
const workspaceAiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => req.ownerId.toString(),
  message: aiLimitMessage,
});
const userAiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => req.user._id.toString(),
  message: aiLimitMessage,
});
const validateGenerationBody = validateBody({
  fields: {
    prompt: {
      type: "string",
      required: true,
      minLength: 1,
      maxLength: 12000,
    },
    schema: { type: "object", required: true },
  },
});
const validateLeadSummaryBody = validateBody({
  fields: {
    leadId: {
      type: "string",
      required: true,
      minLength: 24,
      maxLength: 24,
      pattern: /^[\da-f]{24}$/i,
    },
  },
});
const validateLeadEmailBody = validateBody({
  fields: {
    leadId: {
      type: "string",
      required: true,
      minLength: 24,
      maxLength: 24,
      pattern: /^[\da-f]{24}$/i,
    },
    purpose: {
      type: "string",
      required: true,
      enum: EMAIL_PURPOSES,
    },
    tone: {
      type: "string",
      required: true,
      enum: EMAIL_TONES,
    },
  },
});

router.use(requireAuth, requireWorkspaceMembership);
router.post(
  "/generate-email",
  workspaceAiLimiter,
  userAiLimiter,
  validateLeadEmailBody,
  createLeadEmail,
);
router.post(
  "/lead-summary",
  workspaceAiLimiter,
  userAiLimiter,
  validateLeadSummaryBody,
  createLeadSummary,
);
router.post(
  "/sales-insights",
  workspaceAiLimiter,
  userAiLimiter,
  createSalesInsights,
);
router.post(
  "/generate-structured",
  workspaceAiLimiter,
  userAiLimiter,
  validateGenerationBody,
  generateStructured,
);

export default router;
