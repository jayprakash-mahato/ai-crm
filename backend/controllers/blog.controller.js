import {
  approveBlogPost,
  archiveBlogPost,
  cancelScheduledBlogPost,
  createBlogPost,
  deleteBlogPost,
  getBlogAnalytics,
  getBlogPost,
  listBlogPosts,
  publishBlogPost,
  rejectBlogPost,
  restoreArchivedBlogPost,
  scheduleBlogPost,
  submitBlogPost,
  unpublishBlogPost,
  updateBlogPost,
} from "../services/blog.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export const listBlogPostsController = asyncHandler(async (req, res) => {
  sendSuccess(res, await listBlogPosts({
    ownerId: req.ownerId,
    user: req.user,
    query: req.query,
  }));
});

export const getBlogAnalyticsController = asyncHandler(async (req, res) => {
  sendSuccess(
    res,
    await getBlogAnalytics({ ownerId: req.ownerId, user: req.user }),
  );
});

export const getBlogPostController = asyncHandler(async (req, res) => {
  const post = await getBlogPost({
    ownerId: req.ownerId,
    user: req.user,
    postId: req.params.id,
  });
  sendSuccess(res, { post });
});

export const createBlogPostController = asyncHandler(async (req, res) => {
  const post = await createBlogPost({
    ownerId: req.ownerId,
    actor: req.user,
    input: req.body,
  });
  sendSuccess(res, { post }, 201);
});

export const updateBlogPostController = asyncHandler(async (req, res) => {
  const post = await updateBlogPost({
    ownerId: req.ownerId,
    actor: req.user,
    postId: req.params.id,
    updates: req.body,
  });
  sendSuccess(res, { post });
});

export const deleteBlogPostController = asyncHandler(async (req, res) => {
  sendSuccess(res, await deleteBlogPost({
    ownerId: req.ownerId,
    actor: req.user,
    postId: req.params.id,
  }));
});

const statusController = (action, data = (req) => ({})) =>
  asyncHandler(async (req, res) => {
    const post = await action({
      ownerId: req.ownerId,
      actor: req.user,
      postId: req.params.id,
      ...data(req),
    });
    sendSuccess(res, { post });
  });

export const submitBlogPostController = statusController(submitBlogPost);
export const approveBlogPostController = statusController(approveBlogPost);
export const rejectBlogPostController = statusController(
  rejectBlogPost,
  (req) => ({ reviewComment: req.body.reviewComment }),
);
export const publishBlogPostController = statusController(publishBlogPost);
export const unpublishBlogPostController = statusController(unpublishBlogPost);
export const scheduleBlogPostController = statusController(
  scheduleBlogPost,
  (req) => ({ scheduledAt: req.body.scheduledAt }),
);
export const archiveBlogPostController = statusController(archiveBlogPost);
export const cancelScheduledBlogPostController = statusController(
  cancelScheduledBlogPost,
);
export const restoreArchivedBlogPostController = statusController(
  restoreArchivedBlogPost,
);
