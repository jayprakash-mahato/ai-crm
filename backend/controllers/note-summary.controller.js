import { Note } from "../models/Note.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export const getNoteSummary = asyncHandler(async (req, res) => {
  const [stats] = await Note.aggregate([
    { $match: { ownerId: req.ownerId } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        pinned: { $sum: { $cond: ["$isPinned", 1, 0] } },
        unlinked: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: [{ $ifNull: ["$leadId", null] }, null] },
                  { $eq: [{ $ifNull: ["$contactId", null] }, null] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        total: 1,
        pinned: 1,
        unlinked: 1,
        linked: { $subtract: ["$total", "$unlinked"] },
      },
    },
  ]);

  sendSuccess(res, {
    summary: stats || { total: 0, pinned: 0, linked: 0, unlinked: 0 },
  });
});
