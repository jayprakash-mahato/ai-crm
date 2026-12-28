import assert from "node:assert/strict";
import test from "node:test";
import {
  approveBlogPost,
  archiveBlogPost,
  cancelScheduledBlogPost,
  publishBlogPost,
  rejectBlogPost,
  restoreArchivedBlogPost,
  scheduleBlogPost,
  unpublishBlogPost,
} from "../services/blog.service.js";

const employeeActor = {
  _id: "507f1f77bcf86cd799439011",
  role: "user",
};
const adminActor = {
  _id: "507f1f77bcf86cd799439012",
  role: "owner",
};
const workflowInput = {
  ownerId: adminActor._id,
  actor: employeeActor,
  postId: "507f1f77bcf86cd799439013",
};

test("employees cannot approve, reject, publish, schedule, cancel, archive, or restore posts", async () => {
  const adminOnlyActions = [
    approveBlogPost,
    ({ ownerId, actor, postId }) =>
      rejectBlogPost({
        ownerId,
        actor,
        postId,
        reviewComment: "Review feedback",
      }),
    publishBlogPost,
    unpublishBlogPost,
    ({ ownerId, actor, postId }) =>
      scheduleBlogPost({
        ownerId,
        actor,
        postId,
        scheduledAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    cancelScheduledBlogPost,
    archiveBlogPost,
    restoreArchivedBlogPost,
  ];

  for (const action of adminOnlyActions) {
    await assert.rejects(
      async () => action(workflowInput),
      { statusCode: 403 },
    );
  }
});

test("Admin scheduling rejects dates that are not in the future", async () => {
  await assert.rejects(
    async () =>
      scheduleBlogPost({
        ownerId: adminActor._id,
        actor: adminActor,
        postId: "507f1f77bcf86cd799439013",
        scheduledAt: new Date(Date.now() - 60_000).toISOString(),
      }),
    { statusCode: 400 },
  );
});
