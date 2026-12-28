import { BlogPost } from "../models/BlogPost.js";

const POLL_INTERVAL_MS = 15_000;
const PUBLISH_BATCH_SIZE = 100;
const PUBLISH_HISTORY_COMMENT = "Automatically published at the scheduled time.";

let timer = null;
let pollInProgress = false;

export const publishDueScheduledBlogPosts = async ({
  now = new Date(),
  limit = PUBLISH_BATCH_SIZE,
} = {}) => {
  const duePosts = await BlogPost.find({
    status: "Scheduled",
    scheduledAt: { $lte: now },
  })
    .select("_id ownerId")
    .sort({ scheduledAt: 1, _id: 1 })
    .limit(limit)
    .lean();

  let published = 0;
  for (const duePost of duePosts) {
    const result = await BlogPost.findOneAndUpdate(
      {
        _id: duePost._id,
        ownerId: duePost.ownerId,
        status: "Scheduled",
        scheduledAt: { $lte: now },
      },
      {
        $set: {
          status: "Published",
          scheduledAt: null,
          publishedAt: now,
          updatedBy: duePost.ownerId,
        },
        $push: {
          statusHistory: {
            status: "Published",
            changedBy: duePost.ownerId,
            changedAt: now,
            comment: PUBLISH_HISTORY_COMMENT,
          },
        },
      },
      { new: true, runValidators: true },
    )
      .select("_id")
      .lean();

    if (result) published += 1;
  }

  return { checked: duePosts.length, published };
};

const pollAndLogFailures = async () => {
  if (pollInProgress) return;
  pollInProgress = true;
  try {
    const result = await publishDueScheduledBlogPosts();
    if (result.published > 0) {
      console.info(`Automatically published ${result.published} scheduled blog post(s).`);
    }
  } catch (error) {
    console.error("Scheduled blog publishing failed:", error);
  } finally {
    pollInProgress = false;
  }
};

export const stopBlogScheduler = () => {
  if (timer) clearInterval(timer);
  timer = null;
};

export const startBlogScheduler = () => {
  if (timer) return stopBlogScheduler;
  void pollAndLogFailures();
  timer = setInterval(() => {
    void pollAndLogFailures();
  }, POLL_INTERVAL_MS);
  if (typeof timer.unref === "function") timer.unref();
  return stopBlogScheduler;
};
