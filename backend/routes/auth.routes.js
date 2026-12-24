import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  getCurrentUser,
  login,
  logout,
  logoutAll,
  refresh,
  register,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireTrustedOrigin } from "../middleware/origin.middleware.js";
import {
  validateLoginBody,
  validateRegisterBody,
} from "../middleware/validation.middleware.js";

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Please try again later.",
  },
});
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many refresh attempts. Please try again later.",
  },
});

router.post(
  "/register",
  authLimiter,
  requireTrustedOrigin,
  validateRegisterBody,
  register,
);
router.post(
  "/login",
  authLimiter,
  requireTrustedOrigin,
  validateLoginBody,
  login,
);
router.get("/me", requireAuth, getCurrentUser);
router.post("/refresh", refreshLimiter, requireTrustedOrigin, refresh);
router.post("/logout", requireTrustedOrigin, logout);
router.post("/logout-all", requireTrustedOrigin, requireAuth, logoutAll);

export default router;
