import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { Activity } from "../models/Activity.js";
import { createCrudController } from "../controllers/crud.controller.js";

const schemaFor = (fields) => ({
  path(field) {
    return {
      instance: fields[field] || "String",
      options: {},
      enumValues: [],
      isRequired: field === "name",
    };
  },
});

test("list and detail queries always include the authenticated tenant id", async () => {
  const ownerId = new mongoose.Types.ObjectId();
  const filters = [];
  const result = [{ _id: "record-1" }];
  const Model = {
    modelName: "Lead",
    schema: schemaFor({ name: "String" }),
    find(filter) {
      filters.push(filter);
      return {
        sort() {
          return this;
        },
        skip() {
          return this;
        },
        limit: async () => result,
      };
    },
    countDocuments: async (filter) => {
      filters.push(filter);
      return result.length;
    },
    findOne: async (filter) => {
      filters.push(filter);
      return result[0];
    },
  };
  const controller = createCrudController({
    Model,
    label: "Lead",
    singular: "lead",
    plural: "leads",
    entityType: "lead",
    fields: ["name"],
    filters: [],
    searchFields: ["name"],
    sortFields: ["createdAt"],
    defaultSort: ["createdAt", "desc"],
  });
  const req = {
    ownerId,
    params: { id: "record-1" },
    query: { ownerId: new mongoose.Types.ObjectId().toString() },
  };
  const responses = [];
  const res = {
    status() {
      return this;
    },
    json: (body) => responses.push(body),
  };
  const next = (error) => {
    if (error) throw error;
  };

  await controller.list(req, res, next);
  await controller.get(req, res, next);

  assert.equal(filters.length, 3);
  for (const filter of filters) {
    assert.equal(filter.ownerId.toString(), ownerId.toString());
  }
  assert.equal(filters[0].ownerId.toString(), ownerId.toString());
  assert.equal(responses[0].leads.length, 1);
  assert.equal(responses[1].lead._id, "record-1");
});

test("create ignores client ownership and rejects cross-tenant references", async () => {
  const ownerId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const requestedOwnerId = new mongoose.Types.ObjectId();
  const captured = {};
  const originalActivityCreate = Activity.create;
  Activity.create = async (event) => {
    captured.activity = event;
    return event;
  };

  try {
    const Model = {
      modelName: "Lead",
      schema: schemaFor({ name: "String", contactId: "ObjectId" }),
      create: async (data) => {
        captured.document = data;
        return { ...data, _id: new mongoose.Types.ObjectId() };
      },
    };
    const controller = createCrudController({
      Model,
      label: "Lead",
      singular: "lead",
      plural: "leads",
      entityType: "lead",
      fields: ["name", "contactId"],
      references: {
        contactId: {
          exists: async (filter) => {
            captured.referenceFilter = filter;
            return null;
          },
        },
      },
      filters: [],
      searchFields: [],
      sortFields: ["createdAt"],
      defaultSort: ["createdAt", "desc"],
    });
    const req = {
      ownerId,
      user: { _id: userId },
      body: { name: "Scoped lead", ownerId: requestedOwnerId.toString() },
    };
    const res = {
      status() {
        return this;
      },
      json() {},
    };

    await controller.create(req, res, (error) => {
      if (error) throw error;
    });
    assert.equal(captured.document.ownerId.toString(), ownerId.toString());
    assert.equal(captured.document.createdBy.toString(), userId.toString());
    assert.equal(captured.document.name, "Scoped lead");
    assert.equal(captured.activity.ownerId.toString(), ownerId.toString());

    req.body.contactId = new mongoose.Types.ObjectId().toString();
    await assert.rejects(
      controller.create(req, res, (error) => {
        if (error) throw error;
      }),
      (error) => error.statusCode === 404,
    );
    assert.equal(
      captured.referenceFilter.ownerId.toString(),
      ownerId.toString(),
    );
  } finally {
    Activity.create = originalActivityCreate;
  }
});
