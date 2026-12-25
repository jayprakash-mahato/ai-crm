import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, ClipboardList, FolderKanban } from "lucide-react";
import { Badge, Button, Card, Spinner } from "../components/ui";
import { EmptyState } from "../components/common/EmptyState";
import { PageHeader } from "../components/common/PageHeader";
import { useAuth } from "../context/AuthContext";
import { projectsApi, projectTasksApi } from "../lib/services";
import { shortDate } from "../lib/format";

export default function EmployeeDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ projects: 0, activeProjects: 0, openTasks: 0, completedTasks: 0 });
  const [recentTasks, setRecentTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      projectsApi.list({ page: 1, limit: 1 }),
      projectsApi.list({ page: 1, limit: 1, status: "Active" }),
      projectTasksApi.list({ page: 1, limit: 5, sortBy: "updatedAt", sortOrder: "desc" }),
      projectTasksApi.list({ page: 1, limit: 1, status: "Completed" }),
    ])
      .then(([projects, activeProjects, tasks, completed]) => {
        if (!active) return;
        setStats({
          projects: projects.total,
          activeProjects: activeProjects.total,
          openTasks: Math.max(tasks.total - completed.total, 0),
          completedTasks: completed.total,
        });
        setRecentTasks(tasks.tasks);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Could not load your dashboard");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const metrics = [
    { label: "Assigned projects", value: stats.projects, icon: FolderKanban, tint: "bg-sky-50 text-sky-700" },
    { label: "Active projects", value: stats.activeProjects, icon: FolderKanban, tint: "bg-indigo-50 text-indigo-700" },
    { label: "Open tasks", value: stats.openTasks, icon: ClipboardList, tint: "bg-amber-50 text-amber-700" },
    { label: "Completed tasks", value: stats.completedTasks, icon: CheckCircle2, tint: "bg-emerald-50 text-emerald-700" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={`Welcome, ${user?.name?.split(" ")[0] || "there"}`} subtitle="Here is the latest view of your assigned work." />
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
      {loading ? (
        <div className="flex justify-center py-16" role="status"><Spinner /></div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map(({ label, value, icon: Icon, tint }) => (
              <Card key={label} className="p-5 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-ink-soft">{label}</span>
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tint}`}><Icon className="h-5 w-5" /></span>
                </div>
                <p className="mt-4 text-3xl font-bold tracking-tight text-ink">{value}</p>
              </Card>
            ))}
          </div>
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold text-ink">Recently updated tasks</h2>
                <p className="mt-1 text-sm text-ink-soft">Your latest project work and status.</p>
              </div>
              <Button variant="outline" onClick={() => navigate("/my-tasks")}>
                View all tasks <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
            {recentTasks.length === 0 ? (
              <EmptyState icon={ClipboardList} title="No tasks assigned" description="Tasks assigned to you will appear here." />
            ) : (
              <div className="divide-y divide-line">
                {recentTasks.map((task) => (
                  <div key={task._id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{task.title}</p>
                      <p className="mt-1 text-xs text-ink-soft">{task.projectId?.name || "Project"} · Due {shortDate(task.dueDate)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge className={task.status === "Completed" ? "bg-emerald-50 text-emerald-700" : ""}>{task.status}</Badge>
                      <Link to="/my-tasks" className="text-sm font-medium text-brand-700 hover:text-brand-800">Open</Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
