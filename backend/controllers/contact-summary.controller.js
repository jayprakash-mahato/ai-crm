import { Contact } from "../models/Contact.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

export const getContactSummary = asyncHandler(async (req, res) => {
  const [result = {}] = await Contact.aggregate([
    { $match: { ownerId: req.ownerId } },
    {
      $facet: {
        stats: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              favorites: {
                $sum: { $cond: ["$isFavorite", 1, 0] },
              },
              tagged: {
                $sum: {
                  $cond: [
                    { $gt: [{ $size: { $ifNull: ["$tags", []] } }, 0] },
                    1,
                    0,
                  ],
                },
              },
              companies: { $addToSet: "$company" },
            },
          },
          {
            $project: {
              _id: 0,
              total: 1,
              favorites: 1,
              tagged: 1,
              companies: {
                $size: {
                  $filter: {
                    input: "$companies",
                    as: "company",
                    cond: {
                      $and: [
                        { $ne: ["$$company", ""] },
                        { $ne: ["$$company", null] },
                      ],
                    },
                  },
                },
              },
            },
          },
        ],
        tags: [
          {
            $project: {
              tags: { $setUnion: [{ $ifNull: ["$tags", []] }, []] },
            },
          },
          { $unwind: "$tags" },
          { $group: { _id: "$tags", count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, label: "$_id", count: 1 } },
        ],
      },
    },
  ]);

  sendSuccess(res, {
    summary: {
      stats: result.stats?.[0] || {
        total: 0,
        favorites: 0,
        tagged: 0,
        companies: 0,
      },
      tags: result.tags || [],
    },
  });
});
