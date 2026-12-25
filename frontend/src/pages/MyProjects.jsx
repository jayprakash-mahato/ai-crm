import { useCallback, useEffect, useState } from "react";
import { FolderKanban, Search } from "lucide-react";
import { Badge, Button, Card, Dialog, Field, Input, Select, Spinner } from "../components/ui";
import { EmptyState } from "../components/common/EmptyState";
import { PageHeader } from "../components/common/PageHeader";
import { projectsApi } from "../lib/services";
import { shortDate } from "../lib/format";

const STATUSES = ["Planning", "Active", "Completed", "On Hold"];

export default function MyProjects() {
  const [projects, setProjects] = useState([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    try {
      const response = await projectsApi.list({
        page,
        limit: 50,
        ...(query.trim() ? { q: query.trim() } : {}),
        ...(status ? { status } : {}),
      });
      setProjects(response.projects);
      setPages(response.pages);
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Could not load your projects");
    } finally {
      setLoading(false);
    }
  }, [page, query, status]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader title="My projects" subtitle="Projects assigned to you and the teams you work with." />
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <Field label="Search projects">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
              <Input value={query} onChange={(event) => { setLoading(true); setPage(1); setQuery(event.target.value); }} placeholder="Project name" className="pl-9" />
            </div>
          </Field>
          <Field label="Status">
            <Select value={status} onChange={(event) => { setLoading(true); setPage(1); setStatus(event.target.value); }}>
              <option value="">All statuses</option>
              {STATUSES.map((item) => <option key={item}>{item}</option>)}
            </Select>
          </Field>
        </div>
      </Card>
      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <span>{error}</span><Button size="sm" variant="outline" onClick={() => { setLoading(true); void load(); }}>Retry</Button>
        </div>
      )}
      {loading ? (
        <Card className="flex justify-center py-16" role="status"><Spinner /></Card>
      ) : projects.length === 0 ? (
        <Card><EmptyState icon={FolderKanban} title="No projects assigned" description={query || status ? "No projects match your current filters." : "Your Admin will add you to projects when work is assigned."} /></Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => (
              <Card key={project._id} className="flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-ink">{project.name}</h2>
                    <p className="mt-1 line-clamp-2 min-h-10 text-sm text-ink-soft">{project.description || "No project description."}</p>
                  </div>
                  <Badge className={project.status === "Active" ? "bg-sky-50 text-sky-700" : project.status === "Completed" ? "bg-emerald-50 text-emerald-700" : ""}>{project.status}</Badge>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-surface-muted p-3 text-xs">
                  <div><p className="text-ink-soft">Priority</p><p className="mt-1 font-semibold text-ink">{project.priority}</p></div>
                  <div><p className="text-ink-soft">Deadline</p><p className="mt-1 font-semibold text-ink">{shortDate(project.deadline)}</p></div>
                </div>
                <div className="mt-auto flex items-center justify-between pt-4">
                  <span className="text-xs text-ink-soft">{project.assignedEmployees?.length || 0} teammates</span>
                  <Button variant="outline" size="sm" onClick={() => setSelected(project)}>View details</Button>
                </div>
              </Card>
            ))}
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between text-sm text-ink-soft">
              <span>Page {page} of {pages}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
              </div>
            </div>
          )}
        </>
      )}
      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} title="Project details">
        {selected && (
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold text-ink">{selected.name}</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft">{selected.description || "No description provided."}</p>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-ink-soft">Status</dt><dd className="font-medium">{selected.status}</dd></div>
              <div><dt className="text-ink-soft">Priority</dt><dd className="font-medium">{selected.priority}</dd></div>
              <div><dt className="text-ink-soft">Start date</dt><dd className="font-medium">{shortDate(selected.startDate)}</dd></div>
              <div><dt className="text-ink-soft">Deadline</dt><dd className="font-medium">{shortDate(selected.deadline)}</dd></div>
            </dl>
            <div>
              <h4 className="mb-2 text-sm font-semibold text-ink">Project team</h4>
              <div className="space-y-2">
                {(selected.assignedEmployees || []).map((employee) => (
                  <div key={employee._id} className="rounded-xl bg-surface-muted px-3 py-2">
                    <p className="text-sm font-medium text-ink">{employee.name}</p>
                    <p className="text-xs text-ink-soft">{employee.designation || employee.department || ""}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
