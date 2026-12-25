import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ClipboardCheck, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Dialog, Field, Input, Select, Spinner, Textarea } from "../components/ui";
import { EmptyState } from "../components/common/EmptyState";
import { PageHeader } from "../components/common/PageHeader";
import { employeesApi, projectsApi, projectTasksApi } from "../lib/services";
import { dateInputValue, shortDate } from "../lib/format";

const STATUSES = ["Todo", "In Progress", "Review", "Completed"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const INITIAL_TASK = {
  title: "",
  description: "",
  projectId: "",
  assignedTo: "",
  priority: "Medium",
  status: "Todo",
  startDate: "",
  dueDate: "",
  estimatedHours: "",
};

function TaskFormDialog({ open, task, projects, onClose, onSaved }) {
  const isEditing = Boolean(task);
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: INITIAL_TASK });
  const selectedProjectId = useWatch({ control, name: "projectId" });
  const selectedProject = projects.find((project) => String(project._id) === String(selectedProjectId));
  const assignees = selectedProject?.assignedEmployees || [];

  useEffect(() => {
    if (!open) return;
    reset(
      task
        ? {
            ...INITIAL_TASK,
            title: task.title || "",
            description: task.description || "",
            projectId: task.projectId?._id || task.projectId || "",
            assignedTo: task.assignedTo?._id || task.assignedTo || "",
            priority: task.priority || "Medium",
            status: task.status || "Todo",
            startDate: dateInputValue(task.startDate),
            dueDate: dateInputValue(task.dueDate),
            estimatedHours: task.estimatedHours ?? "",
          }
        : INITIAL_TASK,
    );
  }, [open, task, reset]);

  const submit = async (values) => {
    const payload = {
      title: values.title.trim(),
      description: values.description.trim(),
      projectId: values.projectId,
      assignedTo: values.assignedTo,
      priority: values.priority,
      status: values.status,
      startDate: values.startDate,
      dueDate: values.dueDate,
      estimatedHours: values.estimatedHours === "" ? null : Number(values.estimatedHours),
    };
    try {
      if (isEditing) {
        await projectTasksApi.update(task._id, payload);
        toast.success("Task updated");
      } else {
        await projectTasksApi.create(payload);
        toast.success("Task created");
      }
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error.message || "Could not save task");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? "Edit task" : "Create task"}
      description="Tasks can only be assigned to employees on the selected project."
      className="max-w-3xl"
    >
      <form onSubmit={handleSubmit(submit)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Task title" error={errors.title?.message}>
            <Input {...register("title", { required: "Task title is required", maxLength: 200 })} />
          </Field>
          <Field label="Project" error={errors.projectId?.message}>
            <Select {...register("projectId", { required: "Select a project" })}>
              <option value="">Select a project</option>
              {projects.map((project) => <option key={project._id} value={project._id}>{project.name}</option>)}
            </Select>
          </Field>
          <Field label="Assign employee" error={errors.assignedTo?.message}>
            <Select {...register("assignedTo", { required: "Select an employee" })} disabled={!selectedProjectId}>
              <option value="">Select an employee</option>
              {assignees.filter((employee) => employee.isActive).map((employee) => (
                <option key={employee._id} value={employee._id}>{employee.name} · {employee.email}</option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Select {...register("priority")}>{PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}</Select>
          </Field>
          <Field label="Status">
            <Select {...register("status")}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</Select>
          </Field>
          <Field label="Estimated hours (optional)" error={errors.estimatedHours?.message}>
            <Input type="number" min="0" step="0.25" {...register("estimatedHours", { validate: (value) => value === "" || Number(value) >= 0 || "Hours cannot be negative" })} />
          </Field>
          <Field label="Start date" error={errors.startDate?.message}>
            <Input type="date" {...register("startDate", { required: "Start date is required" })} />
          </Field>
          <Field label="Due date" error={errors.dueDate?.message}>
            <Input type="date" {...register("dueDate", { required: "Due date is required" })} />
          </Field>
        </div>
        <Field label="Description" error={errors.description?.message}>
          <Textarea rows={3} {...register("description", { maxLength: 10000 })} />
        </Field>
        {selectedProjectId && assignees.filter((employee) => employee.isActive).length === 0 && (
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">This project has no active assigned employees. Assign employees to the project before creating tasks.</p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={isSubmitting}>{isEditing ? "Save changes" : "Create task"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function ProjectTasks() {
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({ projectId: "", assignedTo: "", status: "", priority: "" });
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [lookupError, setLookupError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [details, setDetails] = useState(null);

  const load = useCallback(async () => {
    try {
      const taskResponse = await projectTasksApi.list({
        page,
        limit: 50,
        ...(query.trim() ? { q: query.trim() } : {}),
        ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)),
      });
      setTasks(taskResponse.tasks);
      setPages(taskResponse.pages);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message || "Could not load tasks");
    } finally {
      setLoading(false);
    }
  }, [filters, page, query]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    void Promise.all([projectsApi.listAll(), employeesApi.listAll()])
      .then(([projectResponse, employeeResponse]) => {
        setProjects(projectResponse.projects);
        setEmployees(employeeResponse.employees);
      })
      .catch((error) => setLookupError(error.message || "Could not load project and employee options"));
  }, []);

  const employeeMap = useMemo(() => new Map(employees.map((employee) => [String(employee._id), employee])), [employees]);
  const projectMap = useMemo(() => new Map(projects.map((project) => [String(project._id), project])), [projects]);

  const updateFilter = (key, value) => {
    setLoading(true);
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };
  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (task) => {
    setEditing(task);
    setFormOpen(true);
  };
  const deleteTask = async (task) => {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    try {
      await projectTasksApi.remove(task._id);
      toast.success("Task deleted");
      setLoading(true);
      await load();
    } catch (error) {
      toast.error(error.message || "Could not delete task");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Project tasks" subtitle="Assign work and track progress across your employee teams.">
        <Button onClick={openCreate}><Plus className="h-4 w-4" /> Create task</Button>
      </PageHeader>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Field label="Search tasks">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
              <Input value={query} onChange={(event) => { setLoading(true); setPage(1); setQuery(event.target.value); }} placeholder="Title or description" className="pl-9" />
            </div>
          </Field>
          <Field label="Project">
            <Select value={filters.projectId} onChange={(event) => updateFilter("projectId", event.target.value)}>
              <option value="">All projects</option>
              {projects.map((project) => <option key={project._id} value={project._id}>{project.name}</option>)}
            </Select>
          </Field>
          <Field label="Employee">
            <Select value={filters.assignedTo} onChange={(event) => updateFilter("assignedTo", event.target.value)}>
              <option value="">All employees</option>
              {employees.map((employee) => <option key={employee._id} value={employee._id}>{employee.name}</option>)}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((status) => <option key={status}>{status}</option>)}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={filters.priority} onChange={(event) => updateFilter("priority", event.target.value)}>
              <option value="">All priorities</option>
              {PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
            </Select>
          </Field>
        </div>
      </Card>

      {loadError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <span>{loadError}</span>
          <Button size="sm" variant="outline" onClick={() => { setLoading(true); void load(); }}>Retry</Button>
        </div>
      )}
      {lookupError && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{lookupError}</div>}

      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16" role="status"><Spinner /></div>
        ) : tasks.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No project tasks found" description={query || Object.values(filters).some(Boolean) ? "Try changing the search or filters." : "Create a task and assign it to a project employee."} action={!query && !Object.values(filters).some(Boolean) ? <Button onClick={openCreate}><Plus className="h-4 w-4" /> Create task</Button> : null} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-surface-muted text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th scope="col" className="px-5 py-3">Task</th>
                    <th scope="col" className="px-5 py-3">Project</th>
                    <th scope="col" className="px-5 py-3">Assignee</th>
                    <th scope="col" className="px-5 py-3">Due date</th>
                    <th scope="col" className="px-5 py-3">Priority</th>
                    <th scope="col" className="px-5 py-3">Progress</th>
                    <th scope="col" className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {tasks.map((task) => {
                    const project = typeof task.projectId === "object" ? task.projectId : projectMap.get(String(task.projectId));
                    const employee = typeof task.assignedTo === "object" ? task.assignedTo : employeeMap.get(String(task.assignedTo));
                    return (
                      <tr key={task._id} className="hover:bg-surface-muted/60">
                        <td className="max-w-xs px-5 py-4">
                          <button className="block truncate text-left font-semibold text-ink hover:text-brand-700" onClick={() => setDetails(task)}>{task.title}</button>
                          <p className="mt-1 truncate text-xs text-ink-soft">{task.description || "No description"}</p>
                        </td>
                        <td className="px-5 py-4 text-ink-soft">{project?.name || "—"}</td>
                        <td className="px-5 py-4 text-ink-soft">{employee?.name || "—"}</td>
                        <td className="px-5 py-4 text-ink-soft">{shortDate(task.dueDate)}</td>
                        <td className="px-5 py-4"><Badge className={task.priority === "Urgent" ? "bg-rose-50 text-rose-700" : ""}>{task.priority}</Badge></td>
                        <td className="px-5 py-4"><Badge className={task.status === "Completed" ? "bg-emerald-50 text-emerald-700" : task.status === "In Progress" ? "bg-sky-50 text-sky-700" : ""}>{task.status}</Badge></td>
                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openEdit(task)} aria-label={`Edit ${task.title}`}><Pencil className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="sm" onClick={() => void deleteTask(task)} aria-label={`Delete ${task.title}`}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-ink-soft">
              <span>Page {page} of {Math.max(pages, 1)}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <TaskFormDialog open={formOpen} task={editing} projects={projects} onClose={() => setFormOpen(false)} onSaved={() => { setLoading(true); void load(); }} />
      <Dialog open={Boolean(details)} onClose={() => setDetails(null)} title="Task details">
        {details && (
          <div className="space-y-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-lg font-semibold text-ink">{details.title}</h4>
                <Badge>{details.status}</Badge>
                <Badge>{details.priority}</Badge>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{details.description || "No description provided."}</p>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-ink-soft">Project</dt><dd className="font-medium">{details.projectId?.name || "—"}</dd></div>
              <div><dt className="text-ink-soft">Assigned to</dt><dd className="font-medium">{details.assignedTo?.name || "—"}</dd></div>
              <div><dt className="text-ink-soft">Start date</dt><dd className="font-medium">{shortDate(details.startDate)}</dd></div>
              <div><dt className="text-ink-soft">Due date</dt><dd className="font-medium">{shortDate(details.dueDate)}</dd></div>
              <div><dt className="text-ink-soft">Estimated hours</dt><dd className="font-medium">{details.estimatedHours ?? "Not set"}</dd></div>
            </dl>
            <div>
              <h5 className="mb-2 text-sm font-semibold text-ink">Comments ({details.comments?.length || 0})</h5>
              {details.comments?.length ? (
                <div className="max-h-48 space-y-2 overflow-y-auto">
                  {details.comments.map((comment) => (
                    <div key={comment._id} className="rounded-xl bg-surface-muted p-3">
                      <div className="flex justify-between gap-3 text-xs text-ink-soft">
                        <span className="font-medium text-ink">{comment.author?.name || "Team member"}</span>
                        <span>{shortDate(comment.createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{comment.content}</p>
                    </div>
                  ))}
                </div>
              ) : <p className="text-sm text-ink-soft">No comments yet.</p>}
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
