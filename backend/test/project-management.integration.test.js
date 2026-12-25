import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import app from "../app.js";
import { env } from "../config/env.js";
import { Activity } from "../models/Activity.js";
import { Project } from "../models/Project.js";
import { ProjectTask } from "../models/ProjectTask.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { User } from "../models/User.js";

const configuredTestUri = process.env.TEST_MONGO_URI;
let projectTestUri;
if (configuredTestUri) {
  const uri = new URL(configuredTestUri);
  const databaseName = uri.pathname.slice(1).split("?")[0];
  if (
    uri.protocol !== "mongodb:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(uri.hostname) ||
    !databaseName.endsWith("_test")
  ) {
    throw new Error(
      "TEST_MONGO_URI must point to a local MongoDB database ending in _test",
    );
  }
  uri.pathname = `/${databaseName.replace(/_test$/, "_projects_test")}`;
  projectTestUri = uri.toString();
}

test(
  "Admin employee, project, and project-task permissions are enforced",
  { skip: !projectTestUri && "Set TEST_MONGO_URI to run MongoDB management integration tests" },
  async (t) => {
    await mongoose.connect(projectTestUri);
    await mongoose.connection.dropDatabase();
    await Promise.all([
      User.init(),
      Project.init(),
      ProjectTask.init(),
      RefreshToken.init(),
      Activity.init(),
    ]);

    const server = app.listen(0, "127.0.0.1");
    t.after(async () => {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    });
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
    const origin = new URL(env.clientUrl).origin;
    const request = (path, { method = "GET", body, token } = {}) => {
      const headers = { origin };
      if (token) headers.authorization = `Bearer ${token}`;
      if (body !== undefined) headers["content-type"] = "application/json";
      return fetch(`${baseUrl}${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    };
    const createAccount = async (name, email, role = "owner", ownerId) =>
      User.create({
        name,
        email,
        password: "Asecurepassword123",
        role,
        ...(ownerId ? { ownerId } : {}),
      });
    const login = async (email) => {
      const response = await request("/auth/login", {
        method: "POST",
        body: { email, password: "Asecurepassword123" },
      });
      assert.equal(response.status, 200);
      return (await response.json()).token;
    };

    const admin = await createAccount(
      "Management Admin",
      `admin-${Date.now()}@example.com`,
    );
    const adminToken = await login(admin.email);

    const createEmployee = async (suffix) => {
      const response = await request("/admin/employees", {
        method: "POST",
        token: adminToken,
        body: {
          name: `Employee ${suffix}`,
          email: `employee-${suffix}-${Date.now()}@example.com`,
          password: "Asecurepassword123",
          department: "Engineering",
          designation: "Developer",
        },
      });
      assert.equal(response.status, 201);
      const body = await response.json();
      assert.equal(body.employee.role, "user");
      assert.equal("password" in body.employee, false);
      return body.employee;
    };

    const employeeOne = await createEmployee("one");
    const employeeTwo = await createEmployee("two");
    const employeeRoleEscalation = await request("/admin/employees", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Role Escalation Attempt",
        email: `role-attempt-${Date.now()}@example.com`,
        password: "Asecurepassword123",
        department: "Engineering",
        designation: "Developer",
        role: "owner",
      },
    });
    assert.equal(employeeRoleEscalation.status, 400);
    const duplicateEmployee = await request("/admin/employees", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Duplicate Email",
        email: employeeOne.email,
        password: "Asecurepassword123",
        department: "Engineering",
        designation: "Developer",
      },
    });
    assert.equal(duplicateEmployee.status, 409);

    const employeeOneToken = await login(employeeOne.email);
    const employeeTwoToken = await login(employeeTwo.email);
    const employeeCannotCreateEmployee = await request("/admin/employees", {
      method: "POST",
      token: employeeOneToken,
      body: {
        name: "Escalation Attempt",
        email: `escalation-${Date.now()}@example.com`,
        password: "Asecurepassword123",
        department: "Engineering",
        designation: "Developer",
      },
    });
    assert.equal(employeeCannotCreateEmployee.status, 403);

    const projectResponse = await request("/admin/projects", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Assigned Project",
        description: "Shared project scope",
        startDate: "2026-01-01",
        deadline: "2026-12-31",
        priority: "High",
        status: "Active",
        assignedEmployees: [employeeOne._id, employeeTwo._id],
      },
    });
    assert.equal(projectResponse.status, 201);
    const project = (await projectResponse.json()).project;
    assert.equal(project.assignedEmployees.length, 2);

    const employeeProjects = await request("/projects", {
      token: employeeOneToken,
    });
    assert.equal(employeeProjects.status, 200);
    assert.equal((await employeeProjects.json()).total, 1);

    const taskResponse = await request("/admin/project-tasks", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Assigned task",
        projectId: project._id,
        assignedTo: employeeOne._id,
        startDate: "2026-02-01",
        dueDate: "2026-03-01",
      },
    });
    assert.equal(taskResponse.status, 201);
    const task = (await taskResponse.json()).task;

    const invalidProjectAssignment = await request("/admin/project-tasks", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Invalid assignment",
        projectId: project._id,
        assignedTo: (await createAccount(
          "Unassigned Employee",
          `unassigned-${Date.now()}@example.com`,
          "user",
          admin._id,
        ))._id,
        startDate: "2026-02-01",
        dueDate: "2026-03-01",
      },
    });
    assert.equal(invalidProjectAssignment.status, 400);

    const ownTasks = await request("/project-tasks", {
      token: employeeOneToken,
    });
    assert.equal((await ownTasks.json()).total, 1);
    const otherEmployeeTask = await request(`/project-tasks/${task._id}`, {
      token: employeeTwoToken,
    });
    assert.equal(otherEmployeeTask.status, 404);

    const employeeAdminEdit = await request(
      `/admin/project-tasks/${task._id}`,
      {
        method: "PUT",
        token: employeeOneToken,
        body: { assignedTo: employeeTwo._id },
      },
    );
    assert.equal(employeeAdminEdit.status, 403);
    const employeeAssignmentChange = await request(
      `/project-tasks/${task._id}/status`,
      {
        method: "PATCH",
        token: employeeOneToken,
        body: { status: "In Progress", assignedTo: employeeTwo._id },
      },
    );
    assert.equal(employeeAssignmentChange.status, 400);

    const ownStatusUpdate = await request(
      `/project-tasks/${task._id}/status`,
      {
        method: "PATCH",
        token: employeeOneToken,
        body: { status: "In Progress" },
      },
    );
    assert.equal(ownStatusUpdate.status, 200);
    assert.equal((await ownStatusUpdate.json()).task.status, "In Progress");

    const ownComment = await request(`/project-tasks/${task._id}/comments`, {
      method: "POST",
      token: employeeOneToken,
      body: { content: "Work has started." },
    });
    assert.equal(ownComment.status, 201);
    assert.equal((await ownComment.json()).comment.content, "Work has started.");

    await request(`/admin/employees/${employeeOne._id}/status`, {
      method: "PATCH",
      token: adminToken,
      body: { isActive: false },
    });
    const inactiveLogin = await request("/auth/login", {
      method: "POST",
      body: { email: employeeOne.email, password: "Asecurepassword123" },
    });
    assert.equal(inactiveLogin.status, 401);

    const otherAdmin = await createAccount(
      "Other Workspace Admin",
      `other-admin-${Date.now()}@example.com`,
    );
    const otherAdminToken = await login(otherAdmin.email);
    const crossWorkspaceProject = await request(`/projects/${project._id}`, {
      token: otherAdminToken,
    });
    assert.equal(crossWorkspaceProject.status, 404);
  },
);
