import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { Activity } from "../models/Activity.js";
import { Contact } from "../models/Contact.js";
import { Lead, LEAD_PRIORITIES, LEAD_STATUS } from "../models/Lead.js";
import { Note } from "../models/Note.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { Task, TASK_STATUSES } from "../models/Task.js";
import { User } from "../models/User.js";
import { BlogPost, BLOG_POST_STATUSES } from "../models/BlogPost.js";
import { BlogCategory } from "../models/BlogCategory.js";
import { BlogTag } from "../models/BlogTag.js";
import activityRoutes from "../routes/activity.routes.js";

const ownerId = new mongoose.Types.ObjectId();

test("owner accounts resolve their tenant id to their own id", async () => {
  const owner = new User({
    name: "Tenant Owner",
    email: "owner@example.com",
    password: "Asecurepassword123",
  });

  await owner.validate();

  assert.equal(owner.ownerId.toString(), owner._id.toString());
  assert.equal(owner.role, "owner");
  assert.equal(User.schema.path("email").options.unique, true);
  assert.equal(User.schema.path("password").options.select, false);
  assert.equal("password" in owner.toJSON(), false);
});

test("regular users require their tenant owner id", async () => {
  const user = new User({
    name: "Tenant User",
    email: "user@example.com",
    password: "Asecurepassword123",
    role: "user",
  });

  await assert.rejects(user.validate(), (error) => {
    assert.equal(error.name, "ValidationError");
    assert.ok(error.errors.ownerId);
    return true;
  });
});

test("user schema rejects passwords shorter than 12 characters", async () => {
  const user = new User({
    name: "Weak Password User",
    email: "weak-password@example.com",
    password: "Abc123",
  });

  await assert.rejects(user.validate(), (error) => {
    assert.ok(error.errors.password);
    return true;
  });
});

test("CRM models require tenant and audit fields and enforce enums", async () => {
  const validLead = new Lead({
    ownerId,
    createdBy: ownerId,
    updatedBy: ownerId,
    name: "Valid lead",
  });
  await validLead.validate();
  assert.equal(validLead.status, "New");
  assert.equal(validLead.priority, "Medium");
  assert.deepEqual(LEAD_STATUS, ["New", "Qualified", "Proposal", "Won", "Lost"]);
  assert.deepEqual(LEAD_PRIORITIES, ["Low", "Medium", "High"]);

  const invalidLead = new Lead({
    ownerId,
    createdBy: ownerId,
    updatedBy: ownerId,
    name: "Invalid lead",
    status: "Unknown",
  });
  await assert.rejects(invalidLead.validate(), /`Unknown` is not a valid enum value/);

  const task = new Task({
    ownerId,
    createdBy: ownerId,
    title: "Follow up",
  });
  await task.validate();
  assert.equal(task.status, "Open");
  assert.deepEqual(TASK_STATUSES, ["Open", "In Progress", "Completed", "Cancelled"]);

  const contact = new Contact({ name: "Missing owner" });
  await assert.rejects(contact.validate(), (error) => {
    assert.ok(error.errors.ownerId);
    return true;
  });
});

test("tenant-owned collections have owner-prefixed indexes", () => {
  for (const Model of [Lead, Contact, Note, Task, Activity, RefreshToken]) {
    assert.ok(
      Model.schema.indexes().some(([keys]) => keys.ownerId === 1),
      `${Model.modelName} should have an owner-scoped index`,
    );
    assert.equal(Model.schema.path("ownerId").options.required, true);
  }
  assert.equal(RefreshToken.schema.path("tokenHash").options.select, false);
  assert.equal(RefreshToken.schema.path("familyExpiresAt").options.required, true);
  assert.ok(
    RefreshToken.schema.indexes().some(
      ([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0,
    ),
  );
});

test("blog models use tenant-scoped slugs and valid relationships", async () => {
  const category = new BlogCategory({
    ownerId,
    name: "CRM News",
  });
  await category.validate();
  assert.equal(category.slug, "crm-news");

  const tag = new BlogTag({
    ownerId,
    name: "Customer Success",
  });
  await tag.validate();
  assert.equal(tag.slug, "customer-success");

  const post = new BlogPost({
    ownerId,
    createdBy: ownerId,
    updatedBy: ownerId,
    author: ownerId,
    category: category._id,
    tags: [tag._id],
    title: "My First CRM Post",
    description: "A short post description",
    content: "<p>One two three four five.</p>",
  });
  await post.validate();

  assert.equal(post.slug, "my-first-crm-post");
  assert.equal(post.status, "Draft");
  assert.equal(post.wordCount, 5);
  assert.equal(post.readingTime, 1);
  assert.equal(post.statusHistory.length, 1);
  assert.equal(post.statusHistory[0].status, "Draft");
  assert.deepEqual(BLOG_POST_STATUSES, [
    "Draft",
    "Pending Review",
    "Approved",
    "Published",
    "Rejected",
    "Scheduled",
    "Archived",
  ]);

  await assert.rejects(
    new BlogPost({
      ownerId,
      createdBy: ownerId,
      updatedBy: ownerId,
      author: ownerId,
      category: category._id,
      title: "Invalid status",
      content: "Content",
      status: "Unknown",
    }).validate(),
    /`Unknown` is not a valid enum value/,
  );

  assert.ok(
    BlogPost.schema.indexes().some(
      ([keys, options]) => keys.ownerId === 1 && keys.slug === 1 && options.unique === true,
    ),
  );
  assert.ok(
    BlogPost.schema.indexes().some(
      ([keys]) =>
        keys.status === 1 &&
        keys.scheduledAt === 1 &&
        keys._id === 1,
    ),
  );
  assert.ok(
    BlogCategory.schema.indexes().some(
      ([keys, options]) => keys.ownerId === 1 && keys.slug === 1 && options.unique === true,
    ),
  );
  assert.ok(
    BlogCategory.schema.indexes().some(
      ([keys, options]) =>
        keys.ownerId === 1 &&
        keys.name === 1 &&
        options.unique === true &&
        options.collation?.strength === 2,
    ),
  );
  assert.ok(
    BlogTag.schema.indexes().some(
      ([keys, options]) => keys.ownerId === 1 && keys.slug === 1 && options.unique === true,
    ),
  );
  assert.ok(
    BlogTag.schema.indexes().some(
      ([keys, options]) =>
        keys.ownerId === 1 &&
        keys.name === 1 &&
        options.unique === true &&
        options.collation?.strength === 2,
    ),
  );
});

test("activity API is read-only", () => {
  const methods = activityRoutes.stack
    .filter((layer) => layer.route)
    .flatMap((layer) => Object.keys(layer.route.methods));

  assert.ok(methods.includes("get"));
  assert.ok(!methods.includes("post"));
  assert.ok(!methods.includes("patch"));
  assert.ok(!methods.includes("delete"));
});
