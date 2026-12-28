/* Keep HTTP calls here and keep mocked AI/profile responses isolated here. */

import api from "./api";
import {
  mockUser,
  mockAiStatus,
} from "./mockData";

const clone = (d) => JSON.parse(JSON.stringify(d));
// Resolve like a network call would: a short delay + a fresh copy of the data.
const reply = (data, ms = 250) =>
  new Promise((resolve) => setTimeout(() => resolve(clone(data)), ms));
const listAllPages = async (list, key, params = {}) => {
  const items = [];
  let page = 1;
  let response;
  do {
    response = await list({ ...params, page, limit: 100 });
    items.push(...response[key]);
    page += 1;
  } while (page <= response.pages);
  return { ...response, [key]: items, count: items.length, total: items.length };
};
const SALES_INSIGHTS_CACHE_MS = 60 * 1000;
const salesInsightsCache = new Map();
const pendingSalesInsights = new Map();

const requestSalesInsights = async (workspaceKey) => {
  const cached = salesInsightsCache.get(workspaceKey);
  if (cached && cached.expiresAt > Date.now()) return clone(cached.response);

  const pending = pendingSalesInsights.get(workspaceKey);
  if (pending) return pending;

  const request = api.post("/ai/sales-insights").then((response) => {
    salesInsightsCache.set(workspaceKey, {
      response,
      expiresAt: Date.now() + SALES_INSIGHTS_CACHE_MS,
    });
    return response;
  });
  pendingSalesInsights.set(workspaceKey, request);
  try {
    return await request;
  } finally {
    if (pendingSalesInsights.get(workspaceKey) === request) {
      pendingSalesInsights.delete(workspaceKey);
    }
  }
};

/* ── Auth ───────────────────────────────────────────────────────────── */
export const authApi = {
  login: (data) => api.post("/auth/login", data),
  register: (data) => api.post("/auth/register", data),
  me: () => api.get("/auth/me"),
  refresh: () => api.post("/auth/refresh"),
  logout: () => api.post("/auth/logout"),

  updateProfile: (data) => {
    Object.assign(mockUser, data);
    return reply({ success: true, user: mockUser });
  },
};

/* ── Leads ──────────────────────────────────────────────────────────── */
export const leadsApi = {
  list: (params = {}) => api.get("/leads", { params }),
  async listAll(params = {}) {
    const allLeads = [];
    let page = 1;
    let result;
    do {
      result = await api.get("/leads", {
        params: { ...params, page, limit: 100 },
      });
      allLeads.push(...result.leads);
      page += 1;
    } while (page <= result.pages);
    return { ...result, count: allLeads.length, total: allLeads.length, leads: allLeads };
  },
  get: (id) => api.get(`/leads/${id}`),
  create: (data) => api.post("/leads", data),
  update: (id, data) => api.patch(`/leads/${id}`, data),
  remove: (id) => api.delete(`/leads/${id}`),
  bulkRemove: (ids) => api.post("/leads/bulk-delete", { ids }),
  export: (params = {}) =>
    api.get("/leads/export", { params, responseType: "blob" }),
  reorder: (updates) => api.patch("/leads/reorder", { updates }),
};

export const usersApi = {
  assignees: () => api.get("/users/assignees"),
};

export const employeesApi = {
  list: (params = {}) => api.get("/admin/employees", { params }),
  listAll: (params = {}) => listAllPages(employeesApi.list, "employees", params),
  get: (id) => api.get(`/admin/employees/${id}`),
  create: (data) => api.post("/admin/employees", data),
  update: (id, data) => api.put(`/admin/employees/${id}`, data),
  setActive: (id, isActive) =>
    api.patch(`/admin/employees/${id}/status`, { isActive }),
};

export const blogApi = {
  list: (params = {}) => api.get("/blogs", { params }),
  get: (id) => api.get(`/blogs/${id}`),
  create: (data) => api.post("/blogs", data),
  update: (id, data) => api.patch(`/blogs/${id}`, data),
  remove: (id) => api.delete(`/blogs/${id}`),
  submit: (id) => api.post(`/blogs/${id}/submit`),
  approve: (id) => api.post(`/blogs/${id}/approve`),
  reject: (id, reviewComment) =>
    api.post(`/blogs/${id}/reject`, { reviewComment }),
  publish: (id) => api.post(`/blogs/${id}/publish`),
  unpublish: (id) => api.post(`/blogs/${id}/unpublish`),
  schedule: (id, scheduledAt) =>
    api.post(`/blogs/${id}/schedule`, { scheduledAt }),
  cancelSchedule: (id) => api.post(`/blogs/${id}/cancel-schedule`),
  archive: (id) => api.post(`/blogs/${id}/archive`),
  restore: (id) => api.post(`/blogs/${id}/restore`),
  analytics: () => api.get("/blogs/analytics"),
  categories: (params = {}) => api.get("/blogs/categories", { params }),
  categoriesAll: (params = {}) =>
    listAllPages(blogApi.categories, "categories", params),
  createCategory: (data) => api.post("/blogs/categories", data),
  updateCategory: (id, data) => api.patch(`/blogs/categories/${id}`, data),
  removeCategory: (id) => api.delete(`/blogs/categories/${id}`),
  tags: (params = {}) => api.get("/blogs/tags", { params }),
  tagsAll: (params = {}) => listAllPages(blogApi.tags, "tags", params),
  createTag: (data) => api.post("/blogs/tags", data),
  updateTag: (id, data) => api.patch(`/blogs/tags/${id}`, data),
  removeTag: (id) => api.delete(`/blogs/tags/${id}`),
};

export const projectsApi = {
  list: (params = {}) => api.get("/projects", { params }),
  listAll: (params = {}) => listAllPages(projectsApi.list, "projects", params),
  get: (id) => api.get(`/projects/${id}`),
  create: (data) => api.post("/admin/projects", data),
  update: (id, data) => api.put(`/admin/projects/${id}`, data),
  remove: (id) => api.delete(`/admin/projects/${id}`),
};

export const projectTasksApi = {
  list: (params = {}) => api.get("/project-tasks", { params }),
  listAll: (params = {}) =>
    listAllPages(projectTasksApi.list, "tasks", params),
  get: (id) => api.get(`/project-tasks/${id}`),
  create: (data) => api.post("/admin/project-tasks", data),
  update: (id, data) => api.put(`/admin/project-tasks/${id}`, data),
  remove: (id) => api.delete(`/admin/project-tasks/${id}`),
  setStatus: (id, status) =>
    api.patch(`/project-tasks/${id}/status`, { status }),
  addComment: (id, content) =>
    api.post(`/project-tasks/${id}/comments`, { content }),
};

/* ── Contacts ───────────────────────────────────────────────────────── */
export const contactsApi = {
  async list(params = {}) {
    const response = await api.get("/contacts", { params });
    return {
      ...response,
      contacts: response.contacts.map(contactFromApi),
    };
  },
  async listAll(params = {}) {
    const allContacts = [];
    let page = 1;
    let response;
    do {
      response = await contactsApi.list({ ...params, page, limit: 100 });
      allContacts.push(...response.contacts);
      page += 1;
    } while (page <= response.pages);
    return {
      ...response,
      count: allContacts.length,
      total: allContacts.length,
      contacts: allContacts,
    };
  },
  summary: () => api.get("/contacts/summary"),
  async get(id) {
    const response = await api.get(`/contacts/${id}`);
    return { ...response, contact: contactFromApi(response.contact) };
  },
  async create(data) {
    const response = await api.post("/contacts", contactPayload(data));
    return { ...response, contact: contactFromApi(response.contact) };
  },
  async update(id, data) {
    const response = await api.patch(`/contacts/${id}`, contactPayload(data));
    return { ...response, contact: contactFromApi(response.contact) };
  },
  remove: (id) => api.delete(`/contacts/${id}`),
};

function contactFromApi(contact) {
  return { ...contact, favorite: Boolean(contact.isFavorite) };
}

function contactPayload(data) {
  const { favorite, ...fields } = data;
  return favorite === undefined ? fields : { ...fields, isFavorite: favorite };
}

/* ── Notes ──────────────────────────────────────────────────────────── */
export const notesApi = {
  async list(params = {}) {
    const response = await api.get("/notes", { params });
    return {
      ...response,
      notes: response.notes.map(noteFromApi),
    };
  },
  summary: () => api.get("/notes/summary"),
  async get(id) {
    const response = await api.get(`/notes/${id}`);
    return { ...response, note: noteFromApi(response.note) };
  },
  async create(data) {
    const response = await api.post("/notes", notePayload(data));
    return { ...response, note: noteFromApi(response.note) };
  },
  async update(id, data) {
    const response = await api.patch(`/notes/${id}`, notePayload(data));
    return { ...response, note: noteFromApi(response.note) };
  },
  remove: (id) => api.delete(`/notes/${id}`),
};

function noteFromApi(note) {
  return {
    ...note,
    pinned: Boolean(note.isPinned),
    lead: note.leadId ? { _id: note.leadId } : null,
    contact: note.contactId ? { _id: note.contactId } : null,
  };
}

function notePayload(data) {
  const { pinned, lead, ...fields } = data;
  return {
    ...fields,
    ...(pinned === undefined ? {} : { isPinned: pinned }),
    ...(lead === undefined ? {} : { leadId: lead || null }),
  };
}

/* ── Tasks ──────────────────────────────────────────────────────────── */
export const tasksApi = {
  async list(params = {}) {
    const response = await api.get("/tasks", { params });
    return { ...response, tasks: response.tasks.map(taskFromApi) };
  },
  async listAll(params = {}) {
    const allTasks = [];
    let page = 1;
    let response;
    do {
      response = await tasksApi.list({ ...params, page, limit: 100 });
      allTasks.push(...response.tasks);
      page += 1;
    } while (page <= response.pages);
    return {
      ...response,
      count: allTasks.length,
      total: allTasks.length,
      tasks: allTasks,
    };
  },
  async get(id) {
    const response = await api.get(`/tasks/${id}`);
    return { ...response, task: taskFromApi(response.task) };
  },
  async create(data) {
    const response = await api.post("/tasks", taskPayload(data));
    return { ...response, task: taskFromApi(response.task) };
  },
  async update(id, data) {
    const response = await api.patch(`/tasks/${id}`, taskPayload(data));
    return { ...response, task: taskFromApi(response.task) };
  },
  remove: (id) => api.delete(`/tasks/${id}`),
};

function taskFromApi(task) {
  return {
    ...task,
    relatedLead: task.leadId ? { _id: task.leadId } : null,
    relatedContact: task.contactId ? { _id: task.contactId } : null,
  };
}

function taskPayload(data) {
  const { relatedLead, relatedContact, ...fields } = data;
  return {
    ...fields,
    ...(relatedLead === undefined ? {} : { leadId: relatedLead || null }),
    ...(relatedContact === undefined
      ? {}
      : { contactId: relatedContact || null }),
  };
}

/* ── AI ──────────────────────────────────────────────────────────────── */
export const aiApi = {
  // status: () => api.get("/ai/status"),
  status: () => reply(mockAiStatus),

  leadSummary: (data) => api.post("/ai/lead-summary", data),

  generateEmail: (data) => api.post("/ai/generate-email", data),

  salesInsights: (workspaceKey = "workspace") =>
    requestSalesInsights(String(workspaceKey)),
};

/* ── Analytics ──────────────────────────────────────────────────────────── */
export const analyticsApi = {
  overview: (params = {}) => api.get("/analytics/overview", { params }),
};
