import { Activity } from "../models/Activity.js";
import { Contact } from "../models/Contact.js";
import { Lead, LEAD_PRIORITIES, LEAD_SOURCES, LEAD_STATUS } from "../models/Lead.js";
import { Note } from "../models/Note.js";
import { Task, TASK_PRIORITIES, TASK_STATUSES } from "../models/Task.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { normalizeLeadQuery } from "../utils/leadFields.js";
import { createCrudController } from "./crud.controller.js";

export const leadController = createCrudController({
  Model: Lead,
  label: "Lead",
  singular: "lead",
  plural: "leads",
  entityType: "lead",
  fields: [
    "name",
    "email",
    "phone",
    "company",
    "title",
    "contactId",
    "status",
    "priority",
    "source",
    "value",
    "notes",
    "tags",
    "aiSummary",
    "aiRiskScore",
    "isFavorite",
    "order",
    "assignedTo",
  ],
  references: { contactId: Contact, assignedTo: User },
  filters: ["status", "priority", "source", "contactId", "isFavorite", "tags"],
  objectIdFilters: ["contactId"],
  enumFilters: {
    status: LEAD_STATUS,
    priority: LEAD_PRIORITIES,
    source: LEAD_SOURCES,
  },
  booleanFilters: ["isFavorite"],
  searchFields: ["name", "company", "email"],
  textSearch: true,
  sortFields: [
    "name",
    "title",
    "status",
    "priority",
    "source",
    "value",
    "order",
    "createdAt",
    "updatedAt",
  ],
  defaultSort: ["updatedAt", "desc"],
  normalizeQuery: normalizeLeadQuery,
  deleteChecks: [
    { Model: Note, field: "leadId", label: "notes" },
    { Model: Task, field: "leadId", label: "tasks" },
  ],
});

export const contactController = createCrudController({
  Model: Contact,
  label: "Contact",
  singular: "contact",
  plural: "contacts",
  entityType: "contact",
  fields: [
    "name",
    "email",
    "phone",
    "company",
    "title",
    "tags",
    "notes",
    "isFavorite",
  ],
  filters: ["isFavorite", "tags"],
  booleanFilters: ["isFavorite"],
  searchFields: ["name", "company", "email"],
  textSearch: true,
  sortFields: ["name", "company", "createdAt", "updatedAt"],
  defaultSort: ["name", "asc"],
  deleteChecks: [
    { Model: Lead, field: "contactId", label: "leads" },
    { Model: Note, field: "contactId", label: "notes" },
    { Model: Task, field: "contactId", label: "tasks" },
  ],
});

export const noteController = createCrudController({
  Model: Note,
  label: "Note",
  singular: "note",
  plural: "notes",
  entityType: "note",
  fields: ["content", "leadId", "contactId", "isPinned", "tags"],
  references: { leadId: Lead, contactId: Contact },
  filters: ["leadId", "contactId", "isPinned", "tags"],
  objectIdFilters: ["leadId", "contactId"],
  booleanFilters: ["isPinned"],
  searchFields: ["content"],
  sortFields: ["createdAt", "updatedAt", "isPinned"],
  defaultSort: ["updatedAt", "desc"],
  queryFilter(query) {
    if (query.linked === undefined) return {};
    if (query.linked !== "true" && query.linked !== "false") {
      throw new ApiError(400, "Invalid linked filter");
    }
    return query.linked === "true"
      ? {
          $or: [
            { leadId: { $ne: null } },
            { contactId: { $ne: null } },
          ],
        }
      : { leadId: null, contactId: null };
  },
});

export const taskController = createCrudController({
  Model: Task,
  label: "Task",
  singular: "task",
  plural: "tasks",
  entityType: "task",
  fields: [
    "title",
    "description",
    "status",
    "priority",
    "dueDate",
    "leadId",
    "contactId",
    "assignedTo",
    "order",
  ],
  references: { leadId: Lead, contactId: Contact, assignedTo: User },
  filters: ["status", "priority", "leadId", "contactId", "assignedTo"],
  objectIdFilters: ["leadId", "contactId", "assignedTo"],
  enumFilters: { status: TASK_STATUSES, priority: TASK_PRIORITIES },
  searchFields: ["title", "description"],
  sortFields: ["title", "status", "priority", "dueDate", "order", "createdAt", "updatedAt"],
  defaultSort: ["dueDate", "asc"],
  deleteChecks: [],
});

export const activityController = createCrudController({
  Model: Activity,
  label: "Activity",
  singular: "activity",
  plural: "activities",
  entityType: "activity",
  fields: [],
  filters: ["entityType", "entityId", "actorId"],
  enumFilters: {
    entityType: ["lead", "contact", "note", "task", "project", "projectTask", "user"],
  },
  searchFields: ["summary", "action"],
  sortFields: ["createdAt"],
  defaultSort: ["createdAt", "desc"],
});
