/* Keep HTTP calls here; only authentication and lead management are connected
   to the API. Other CRM areas continue to use their existing mock services. */

import api from "./api";
import {
  mockUser,
  makeLeads,
  makeContacts,
  makeTasks,
  mockAiStatus,
  mockAiSummary,
  mockAiEmail,
  mockAiInsights,
} from "./mockData";

/* In-memory data still supports mock pages and their related lead selectors. */
let leads = makeLeads();
let contacts = makeContacts();
let tasks = makeTasks();

const uid = () => "id_" + Math.random().toString(36).slice(2, 10);
const clone = (d) => JSON.parse(JSON.stringify(d));
// Resolve like a network call would: a short delay + a fresh copy of the data.
const reply = (data, ms = 250) =>
  new Promise((resolve) => setTimeout(() => resolve(clone(data)), ms));

const leadLite = (id) => {
  const l = leads.find((x) => x._id === id);
  return l ? { _id: l._id, name: l.name, company: l.company } : null;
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

export const mockLeadsApi = {
  list: () => reply({ success: true, count: leads.length, leads }),
};

export const usersApi = {
  assignees: () => api.get("/users/assignees"),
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
  // list: (params) => api.get("/tasks", { params }),
  list: () => reply({ success: true, count: tasks.length, tasks }),

  // create: (data) => api.post("/tasks", data),
  create: (data) => {
    const task = {
      _id: uid(),
      description: "",
      relatedContact: null,
      createdAt: new Date().toISOString(),
      ...data,
      relatedLead: data.relatedLead ? leadLite(data.relatedLead) : null,
      completedAt: data.status === "Completed" ? new Date().toISOString() : null,
    };
    tasks = [task, ...tasks];
    return reply({ success: true, task });
  },

  // update: (id, data) => api.put(`/tasks/${id}`, data),
  update: (id, data) => {
    tasks = tasks.map((t) => {
      if (t._id !== id) return t;
      const next = { ...t, ...data };
      if ("relatedLead" in data)
        next.relatedLead = data.relatedLead ? leadLite(data.relatedLead) : null;
      if (data.status === "Completed" && !next.completedAt)
        next.completedAt = new Date().toISOString();
      if (data.status && data.status !== "Completed") next.completedAt = null;
      return next;
    });
    return reply({ success: true, task: tasks.find((t) => t._id === id) });
  },

  // remove: (id) => api.delete(`/tasks/${id}`),
  remove: (id) => {
    tasks = tasks.filter((t) => t._id !== id);
    return reply({ success: true, message: "Task deleted" });
  },
};

/* ── AI (canned mock responses) ─────────────────────────────────────── */
export const aiApi = {
  // status: () => api.get("/ai/status"),
  status: () => reply(mockAiStatus),

  // leadSummary: (data) => api.post("/ai/lead-summary", data),
  leadSummary: () => reply(mockAiSummary, 800),

  // generateEmail: (data) => api.post("/ai/generate-email", data),
  generateEmail: () => reply(mockAiEmail, 900),

  // salesInsights: (data) => api.post("/ai/sales-insights", data),
  salesInsights: () => reply(mockAiInsights, 900),
};

/* ── Analytics (computed from the in-memory leads, so the dashboard always
      matches the Leads/Pipeline pages) ──────────────────────────────────── */
export const analyticsApi = {
  // overview: () => api.get("/analytics/overview"),
  overview: () => reply(buildOverview()),
};

function buildOverview() {
  const stages = ["New", "Qualified", "Proposal", "Won", "Lost"];
  const byStage = Object.fromEntries(stages.map((s) => [s, { count: 0, value: 0 }]));
  let totalValue = 0;
  let wonValue = 0;

  for (const l of leads) {
    const b = byStage[l.status] || (byStage[l.status] = { count: 0, value: 0 });
    b.count += 1;
    b.value += l.value || 0;
    totalValue += l.value || 0;
    if (l.status === "Won") wonValue += l.value || 0;
  }
  const won = byStage.Won.count;
  const lost = byStage.Lost.count;
  const closed = won + lost;
  const conversionRate = closed ? Math.round((won / closed) * 100) : 0;

  // Last 6 months trend from lead createdAt.
  const labels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: labels[d.getMonth()] });
  }
  const idx = Object.fromEntries(months.map((m, i) => [m.key, i]));
  const trend = months.map((m) => ({ month: m.label, leads: 0, won: 0 }));
  for (const l of leads) {
    const d = new Date(l.createdAt);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (idx[key] !== undefined) {
      trend[idx[key]].leads += 1;
      if (l.status === "Won") trend[idx[key]].won += l.value || 0;
    }
  }

  const recentLeads = [...leads]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 6)
    .map((l) => ({
      id: l._id,
      name: l.name,
      company: l.company,
      status: l.status,
      value: l.value,
      updatedAt: l.updatedAt,
    }));

  return {
    success: true,
    stats: {
      revenueWon: wonValue,
      pipelineValue: totalValue,
      totalLeads: leads.length,
      totalContacts: contacts.length,
      openTasks: tasks.filter((t) => t.status !== "Completed").length,
      conversionRate,
    },
    pipeline: stages.map((s) => ({ stage: s, count: byStage[s].count, value: byStage[s].value })),
    trend,
    recentLeads,
  };
}
