import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/ApiResponse.js";
import { validateModelBody } from "../middleware/validation.middleware.js";
import { createResourceService } from "../services/resource.service.js";

export const createCrudController = (config) => {
  const service = createResourceService(config);

  return {
    validateCreate: validateModelBody(config.Model, config.fields),
    validateUpdate: validateModelBody(config.Model, config.fields, {
      partial: true,
    }),
    findCursor: ({ ownerId, query }) =>
      service.findCursor({
        ownerId,
        query: config.normalizeQuery
          ? config.normalizeQuery(query)
          : query,
      }),

    list: asyncHandler(async (req, res) => {
      const result = await service.list({
        ownerId: req.ownerId,
        query: config.normalizeQuery
          ? config.normalizeQuery(req.query)
          : req.query,
      });
      sendSuccess(res, result);
    }),

    get: asyncHandler(async (req, res) => {
      const document = await service.get({
        ownerId: req.ownerId,
        id: req.params.id,
      });
      sendSuccess(res, { [config.singular]: document });
    }),

    create: asyncHandler(async (req, res) => {
      const document = await service.create({
        ownerId: req.ownerId,
        actorId: req.user._id,
        body: req.body,
      });
      sendSuccess(res, { [config.singular]: document }, 201);
    }),

    update: asyncHandler(async (req, res) => {
      const document = await service.update({
        ownerId: req.ownerId,
        actorId: req.user._id,
        id: req.params.id,
        body: req.body,
      });
      sendSuccess(res, { [config.singular]: document });
    }),

    remove: asyncHandler(async (req, res) => {
      await service.remove({
        ownerId: req.ownerId,
        actorId: req.user._id,
        id: req.params.id,
      });
      sendSuccess(res, { message: `${config.label} deleted` });
    }),
  };
};
