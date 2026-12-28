import { Router } from "express";
import {
  approveBlogPostController,
  archiveBlogPostController,
  cancelScheduledBlogPostController,
  createBlogPostController,
  deleteBlogPostController,
  getBlogAnalyticsController,
  getBlogPostController,
  listBlogPostsController,
  publishBlogPostController,
  rejectBlogPostController,
  restoreArchivedBlogPostController,
  scheduleBlogPostController,
  submitBlogPostController,
  unpublishBlogPostController,
  updateBlogPostController,
} from "../controllers/blog.controller.js";
import {
  categoriesController,
  tagsController,
} from "../controllers/blog-taxonomy.controller.js";
import {
  requireAdmin,
  requireAuth,
  requireWorkspaceMembership,
} from "../middleware/auth.middleware.js";
import {
  validateBlogCreateBody,
  validateBlogRejectBody,
  validateBlogScheduleBody,
  validateBlogUpdateBody,
  validateCreateBlogCategoryBody,
  validateCreateBlogTagBody,
  validateOptionalEmptyBody,
  validateObjectIdParam,
  validateUpdateBlogCategoryBody,
  validateUpdateBlogTagBody,
} from "../middleware/validation.middleware.js";

const router = Router();

router.use(requireAuth, requireWorkspaceMembership);
router.get("/analytics", getBlogAnalyticsController);
router.get("/categories", categoriesController.list);
router.post(
  "/categories",
  requireAdmin,
  validateCreateBlogCategoryBody,
  categoriesController.create,
);
router.patch(
  "/categories/:id",
  requireAdmin,
  validateObjectIdParam(),
  validateUpdateBlogCategoryBody,
  categoriesController.update,
);
router.delete(
  "/categories/:id",
  requireAdmin,
  validateObjectIdParam(),
  categoriesController.remove,
);
router.get("/tags", tagsController.list);
router.post(
  "/tags",
  requireAdmin,
  validateCreateBlogTagBody,
  tagsController.create,
);
router.patch(
  "/tags/:id",
  requireAdmin,
  validateObjectIdParam(),
  validateUpdateBlogTagBody,
  tagsController.update,
);
router.delete(
  "/tags/:id",
  requireAdmin,
  validateObjectIdParam(),
  tagsController.remove,
);
router.get("/", listBlogPostsController);
router.post("/", validateBlogCreateBody, createBlogPostController);
router.get("/:id", validateObjectIdParam(), getBlogPostController);
router.patch(
  "/:id",
  validateObjectIdParam(),
  validateBlogUpdateBody,
  updateBlogPostController,
);
router.delete("/:id", validateObjectIdParam(), deleteBlogPostController);
router.post(
  "/:id/submit",
  validateObjectIdParam(),
  validateOptionalEmptyBody,
  submitBlogPostController,
);
router.post(
  "/:id/approve",
  requireAdmin,
  validateObjectIdParam(),
  validateOptionalEmptyBody,
  approveBlogPostController,
);
router.post(
  "/:id/reject",
  requireAdmin,
  validateObjectIdParam(),
  validateBlogRejectBody,
  rejectBlogPostController,
);
router.post(
  "/:id/publish",
  requireAdmin,
  validateObjectIdParam(),
  validateOptionalEmptyBody,
  publishBlogPostController,
);
router.post(
  "/:id/unpublish",
  requireAdmin,
  validateObjectIdParam(),
  validateOptionalEmptyBody,
  unpublishBlogPostController,
);
router.post(
  "/:id/schedule",
  requireAdmin,
  validateObjectIdParam(),
  validateBlogScheduleBody,
  scheduleBlogPostController,
);
router.post(
  "/:id/cancel-schedule",
  requireAdmin,
  validateObjectIdParam(),
  validateOptionalEmptyBody,
  cancelScheduledBlogPostController,
);
router.post(
  "/:id/archive",
  requireAdmin,
  validateObjectIdParam(),
  validateOptionalEmptyBody,
  archiveBlogPostController,
);
router.post(
  "/:id/restore",
  requireAdmin,
  validateObjectIdParam(),
  validateOptionalEmptyBody,
  restoreArchivedBlogPostController,
);

export default router;
