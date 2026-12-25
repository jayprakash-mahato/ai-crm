import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck, Eye, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Dialog, Field, Input, Select, Spinner, Textarea } from "../components/ui";
import { EmptyState } from "../components/common/EmptyState";
import { PageHeader } from "../components/common/PageHeader";
import { projectTasksApi } from "../lib/services";
import { shortDate } from "../lib/format";

const STATUSES = ["Todo", "In Progress", "Review", "Completed"];

export default function MyTasks() {
  const [tasks, setTasks] = useState([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [comment, setComment] = useState("");
  const [commenting, setCommenting] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await projectTasksApi.list({
        page,
        limit: 50,
        ...(query.trim() ? { q: query.trim() } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      setTasks(response.tasks);
      setPages(response.pages);
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Could not load your tasks");
    } finally {
      setLoading(false);
    }
  }, [page, query, statusFilter]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const changeStatus = async (task, status) => {
    try {
      const response = await projectTasksApi.setStatus(task._id, status);
      setSelected((current) => current?._id === task._id ? response.task : current);
      toast.success("Task status updated");
      setLoading(true);
      await load();
    } catch (requestError) {
      toast.error(requestError.message || "Could not update task status");
    }
  };

  const addComment = async (event) => {
    event.preventDefault();
    const content = comment.trim();
    if (!selected || !content) return;
    setCommenting(true);
    try {
      const response = await projectTasksApi.addComment(selected._id, content);
      setSelected((current) =>
        current?._id === selected._id
          ? { ...current, comments: [...(current.comments || []), response.comment] }
          : current,
      );
      setComment("");
      toast.success("Comment added");
    } catch (requestError) {
      toast.error(requestError.message || "Could not add comment");
    } finally {
      setCommenting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="My tasks" subtitle="Update progress and collaborate on your assigned work." />
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <Field label="Search tasks">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
              <Input value={query} onChange={(event) => { setLoading(true); setPage(1); setQuery(event.target.value); }} placeholder="Title or description" className="pl-9" />
            </div>
          </Field>
          <Field label="Status">
            <Select value={statusFilter} onChange={(event) => { setLoading(true); setPage(1); setStatusFilter(event.target.value); }}>
              <option value="">All statuses</option>
              {STATUSES.map((status) => <option key={status}>{status}</option>)}
            </Select>
          </Field>
        </div>
      </Card>
      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <span>{error}</span><Button size="sm" variant="outline" onClick={() => { setLoading(true); void load(); }}>Retry</Button>
        </div>
      )}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16" role="status"><Spinner /></div>
        ) : tasks.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No tasks assigned" description={query || statusFilter ? "No tasks match your current filters." : "Your Admin will assign project tasks to you."} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-surface-muted text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th scope="col" className="px-5 py-3">Task</th>
                    <th scope="col" className="px-5 py-3">Project</th>
                    <th scope="col" className="px-5 py-3">Due date</th>
                    <th scope="col" className="px-5 py-3">Priority</th>
                    <th scope="col" className="px-5 py-3">Status</th>
                    <th scope="col" className="px-5 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {tasks.map((task) => (
                    <tr key={task._id} className="hover:bg-surface-muted/60">
                      <td className="max-w-sm px-5 py-4">
                        <p className="truncate font-semibold text-ink">{task.title}</p>
                        <p className="mt-1 truncate text-xs text-ink-soft">{task.description || "No description"}</p>
                      </td>
                      <td className="px-5 py-4 text-ink-soft">{task.projectId?.name || "—"}</td>
                      <td className="px-5 py-4 text-ink-soft">{shortDate(task.dueDate)}</td>
                      <td className="px-5 py-4"><Badge className={task.priority === "Urgent" ? "bg-rose-50 text-rose-700" : ""}>{task.priority}</Badge></td>
                      <td className="px-5 py-4">
                        <Select
                          aria-label={`Update status for ${task.title}`}
                          value={task.status}
                          onChange={(event) => void changeStatus(task, event.target.value)}
                          className="w-36"
                        >
                          {STATUSES.map((status) => <option key={status}>{status}</option>)}
                        </Select>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Button variant="ghost" size="sm" onClick={() => { setSelected(task); setComment(""); }} aria-label={`View ${task.title} details`}>
                          <Eye className="h-4 w-4" /> Details
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-ink-soft">
                <span>Page {page} of {pages}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} title="Task details" className="max-w-2xl">
        {selected && (
          <div className="space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-semibold text-ink">{selected.title}</h3>
                <Badge>{selected.priority}</Badge>
              </div>
              <p className="mt-1 text-sm text-ink-soft">{selected.projectId?.name || "Project"} · Due {shortDate(selected.dueDate)}</p>
              <p className="mt-3 whitespace-pre-wrap text-sm text-ink">{selected.description || "No description provided."}</p>
            </div>
            <Field label="Update task status">
              <Select value={selected.status} onChange={(event) => void changeStatus(selected, event.target.value)}>
                {STATUSES.map((status) => <option key={status}>{status}</option>)}
              </Select>
            </Field>
            <div>
              <h4 className="mb-2 text-sm font-semibold text-ink">Comments ({selected.comments?.length || 0})</h4>
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {selected.comments?.map((item) => (
                  <div key={item._id} className="rounded-xl bg-surface-muted p-3">
                    <div className="flex justify-between gap-3 text-xs text-ink-soft">
                      <span className="font-medium text-ink">{item.author?.name || "Team member"}</span>
                      <span>{shortDate(item.createdAt)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{item.content}</p>
                  </div>
                ))}
                {!selected.comments?.length && <p className="text-sm text-ink-soft">No comments yet.</p>}
              </div>
            </div>
            <form onSubmit={addComment} className="space-y-3">
              <Field label="Add a comment">
                <Textarea value={comment} onChange={(event) => setComment(event.target.value)} maxLength={3000} rows={3} placeholder="Share an update or ask a question…" />
              </Field>
              <div className="flex justify-end">
                <Button type="submit" loading={commenting} disabled={!comment.trim()}>Post comment</Button>
              </div>
            </form>
          </div>
        )}
      </Dialog>
    </div>
  );
}
