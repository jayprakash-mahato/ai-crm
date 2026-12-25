import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { FolderKanban, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar, Badge, Button, Card, Dialog, Field, Input, Select, Spinner, Textarea } from "../components/ui";
import { EmptyState } from "../components/common/EmptyState";
import { PageHeader } from "../components/common/PageHeader";
import { employeesApi, projectsApi } from "../lib/services";
import { currency, dateInputValue, shortDate } from "../lib/format";

const PROJECT_STATUSES = ["Planning", "Active", "Completed", "On Hold"];
const PROJECT_PRIORITIES = ["Low", "Medium", "High"];
const INITIAL_PROJECT = {
  name: "",
  description: "",
  startDate: "",
  deadline: "",
  priority: "Medium",
  status: "Planning",
  budget: "",
  assignedEmployees: [],
};

function ProjectFormDialog({ open, project, employees, onClose, onSaved }) {
  const isEditing = Boolean(project);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: INITIAL_PROJECT });

  useEffect(() => {
    if (!open) return;
    reset(
      project
        ? {
            ...INITIAL_PROJECT,
            name: project.name || "",
            description: project.description || "",
            startDate: dateInputValue(project.startDate),
            deadline: dateInputValue(project.deadline),
            priority: project.priority || "Medium",
            status: project.status || "Planning",
            budget: project.budget ?? "",
            assignedEmployees: (project.assignedEmployees || []).map((employee) =>
              String(typeof employee === "object" ? employee._id : employee),
            ),
          }
        : INITIAL_PROJECT,
    );
  }, [open, project, reset]);

  const submit = async (values) => {
    const payload = {
      name: values.name.trim(),
      description: values.description.trim(),
      startDate: values.startDate,
      deadline: values.deadline,
      priority: values.priority,
      status: values.status,
      budget: values.budget === "" ? null : Number(values.budget),
      assignedEmployees: values.assignedEmployees,
    };
    try {
      if (isEditing) {
        await projectsApi.update(project._id, payload);
        toast.success("Project updated");
      } else {
        await projectsApi.create(payload);
        toast.success("Project created");
      }
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error.message || "Could not save project");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? "Edit project" : "Create project"}
      description="Set the project details and choose the employees who can access it."
      className="max-w-3xl"
    >
      <form onSubmit={handleSubmit(submit)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project name" error={errors.name?.message}>
            <Input {...register("name", { required: "Project name is required", maxLength: 160 })} />
          </Field>
          <Field label="Priority">
            <Select {...register("priority")}>
              {PROJECT_PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
            </Select>
          </Field>
          <Field label="Start date" error={errors.startDate?.message}>
            <Input type="date" {...register("startDate", { required: "Start date is required" })} />
          </Field>
          <Field label="Deadline" error={errors.deadline?.message}>
            <Input type="date" {...register("deadline", { required: "Deadline is required" })} />
          </Field>
          <Field label="Status">
            <Select {...register("status")}>
              {PROJECT_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </Select>
          </Field>
          <Field label="Budget (optional)" error={errors.budget?.message}>
            <Input
              type="number"
              min="0"
              step="0.01"
              {...register("budget", {
                validate: (value) => value === "" || Number(value) >= 0 || "Budget cannot be negative",
              })}
            />
          </Field>
        </div>
        <Field label="Description" error={errors.description?.message}>
          <Textarea rows={3} {...register("description", { maxLength: 10000 })} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Assigned employees</legend>
          <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-line p-2">
            {employees.length === 0 ? (
              <p className="px-2 py-3 text-sm text-ink-soft">Create an active employee before assigning this project.</p>
            ) : employees.map((employee) => (
              <label key={employee._id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-muted">
                <input
                  type="checkbox"
                  value={String(employee._id)}
                  {...register("assignedEmployees")}
                  className="h-4 w-4 rounded border-line accent-brand-600"
                />
                <Avatar name={employee.name} src={employee.profileImage} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{employee.name}</span>
                  <span className="block truncate text-xs text-ink-soft">{employee.email}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={isSubmitting}>{isEditing ? "Save changes" : "Create project"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Projects() {
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [details, setDetails] = useState(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  const load = useCallback(async () => {
    try {
      const projectResponse = await projectsApi.list({
        page,
        limit: 50,
        ...(query.trim() ? { q: query.trim() } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      setProjects(projectResponse.projects);
      setPages(projectResponse.pages);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message || "Could not load projects");
    } finally {
      setLoading(false);
    }
  }, [page, query, statusFilter]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    void employeesApi
      .listAll({ isActive: "true" })
      .then((response) => setEmployees(response.employees))
      .catch((error) => toast.error(error.message || "Could not load employees"));
  }, []);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (project) => {
    setEditing(project);
    setFormOpen(true);
  };
  const deleteProject = async (project) => {
    if (!window.confirm(`Delete "${project.name}"? Projects with tasks must be cleared first.`)) return;
    try {
      await projectsApi.remove(project._id);
      toast.success("Project deleted");
      setLoading(true);
      await load();
    } catch (error) {
      toast.error(error.message || "Could not delete project");
    }
  };

  const employeeMap = useMemo(
    () => new Map(employees.map((employee) => [String(employee._id), employee])),
    [employees],
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Projects" subtitle="Plan work, manage project teams, and monitor delivery.">
        <Button onClick={openCreate}><Plus className="h-4 w-4" /> Create project</Button>
      </PageHeader>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <Field label="Search projects">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
              <Input value={query} onChange={(event) => { setLoading(true); setPage(1); setQuery(event.target.value); }} placeholder="Project name" className="pl-9" />
            </div>
          </Field>
          <Field label="Status">
            <Select value={statusFilter} onChange={(event) => { setLoading(true); setPage(1); setStatusFilter(event.target.value); }}>
              <option value="">All statuses</option>
              {PROJECT_STATUSES.map((status) => <option key={status}>{status}</option>)}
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

      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16" role="status"><Spinner /></div>
        ) : projects.length === 0 ? (
          <EmptyState icon={FolderKanban} title="No projects found" description={query || statusFilter ? "Try changing the search or status filter." : "Create a project to organize employee work."} action={!query && !statusFilter ? <Button onClick={openCreate}><Plus className="h-4 w-4" /> Create project</Button> : null} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-surface-muted text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th scope="col" className="px-5 py-3">Project</th>
                    <th scope="col" className="px-5 py-3">Timeline</th>
                    <th scope="col" className="px-5 py-3">Priority</th>
                    <th scope="col" className="px-5 py-3">Team</th>
                    <th scope="col" className="px-5 py-3">Status</th>
                    <th scope="col" className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {projects.map((project) => (
                    <tr key={project._id} className="hover:bg-surface-muted/60">
                      <td className="max-w-xs px-5 py-4">
                        <button className="block truncate text-left font-semibold text-ink hover:text-brand-700" onClick={() => setDetails(project)}>{project.name}</button>
                        <p className="mt-1 truncate text-xs text-ink-soft">{project.description || "No description"}</p>
                      </td>
                      <td className="px-5 py-4 text-xs text-ink-soft">
                        <span className="block">Starts {shortDate(project.startDate)}</span>
                        <span className="mt-1 block">Due {shortDate(project.deadline)}</span>
                      </td>
                      <td className="px-5 py-4"><Badge>{project.priority}</Badge></td>
                      <td className="px-5 py-4">
                        <div className="flex items-center -space-x-2">
                          {(project.assignedEmployees || []).slice(0, 4).map((person) => {
                            const employee = typeof person === "object" ? person : employeeMap.get(String(person));
                            return employee ? <Avatar key={employee._id} name={employee.name} src={employee.profileImage} size="sm" className="border-2 border-surface" /> : null;
                          })}
                          <span className="ml-3 text-xs text-ink-soft">{(project.assignedEmployees || []).length} assigned</span>
                        </div>
                      </td>
                      <td className="px-5 py-4"><Badge className={project.status === "Active" ? "bg-sky-50 text-sky-700" : project.status === "Completed" ? "bg-emerald-50 text-emerald-700" : ""}>{project.status}</Badge></td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(project)} aria-label={`Edit ${project.name}`}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="sm" onClick={() => void deleteProject(project)} aria-label={`Delete ${project.name}`}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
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

      <ProjectFormDialog open={formOpen} project={editing} employees={employees} onClose={() => setFormOpen(false)} onSaved={() => { setLoading(true); void load(); }} />
      <Dialog open={Boolean(details)} onClose={() => setDetails(null)} title="Project details">
        {details && (
          <div className="space-y-5">
            <div>
              <h4 className="text-lg font-semibold text-ink">{details.name}</h4>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft">{details.description || "No description provided."}</p>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-ink-soft">Status</dt><dd className="font-medium">{details.status}</dd></div>
              <div><dt className="text-ink-soft">Priority</dt><dd className="font-medium">{details.priority}</dd></div>
              <div><dt className="text-ink-soft">Start date</dt><dd className="font-medium">{shortDate(details.startDate)}</dd></div>
              <div><dt className="text-ink-soft">Deadline</dt><dd className="font-medium">{shortDate(details.deadline)}</dd></div>
              <div><dt className="text-ink-soft">Budget</dt><dd className="font-medium">{details.budget == null ? "Not set" : currency(details.budget)}</dd></div>
            </dl>
            <div>
              <h5 className="mb-2 text-sm font-semibold text-ink">Assigned team</h5>
              <div className="space-y-2">
                {(details.assignedEmployees || []).map((person) => {
                  const employee = typeof person === "object" ? person : employeeMap.get(String(person));
                  return employee ? (
                    <div key={employee._id} className="flex items-center gap-3 rounded-xl bg-surface-muted p-3">
                      <Avatar name={employee.name} src={employee.profileImage} />
                      <div><p className="text-sm font-medium text-ink">{employee.name}</p><p className="text-xs text-ink-soft">{employee.email}</p></div>
                    </div>
                  ) : null;
                })}
                {(details.assignedEmployees || []).length === 0 && <p className="text-sm text-ink-soft">No employees assigned yet.</p>}
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
