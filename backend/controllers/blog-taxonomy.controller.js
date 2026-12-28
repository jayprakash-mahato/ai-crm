import {
  createBlogTaxonomy,
  deleteBlogTaxonomy,
  listBlogTaxonomy,
  updateBlogTaxonomy,
} from "../services/blog-taxonomy.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";

const controllerFor = (type) => ({
  list: asyncHandler(async (req, res) => {
    const result = await listBlogTaxonomy({
      ownerId: req.ownerId,
      type,
      query: req.query,
    });
    sendSuccess(res, result);
  }),
  create: asyncHandler(async (req, res) => {
    const record = await createBlogTaxonomy({
      ownerId: req.ownerId,
      type,
      input: req.body,
    });
    sendSuccess(
      res,
      { [type === "categories" ? "category" : "tag"]: record },
      201,
    );
  }),
  update: asyncHandler(async (req, res) => {
    const record = await updateBlogTaxonomy({
      ownerId: req.ownerId,
      type,
      id: req.params.id,
      updates: req.body,
    });
    sendSuccess(res, { [type === "categories" ? "category" : "tag"]: record });
  }),
  remove: asyncHandler(async (req, res) => {
    const result = await deleteBlogTaxonomy({
      ownerId: req.ownerId,
      type,
      id: req.params.id,
    });
    sendSuccess(res, result);
  }),
});

export const categoriesController = controllerFor("categories");
export const tagsController = controllerFor("tags");
