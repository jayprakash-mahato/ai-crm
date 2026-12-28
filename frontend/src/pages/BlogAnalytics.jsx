import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  BookOpen,
  CalendarDays,
  Clock3,
  Eye,
  FileText,
  ThumbsDown,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader } from "../components/common/PageHeader";
import { BlogStatusBadge } from "../components/blogs/BlogStatusBadge";
import { Button, Card, CardTitle, Skeleton } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { shortDate, timeOf } from "../lib/format";
import { blogApi } from "../lib/services";

const STATUS_LINKS = {
  "Draft": "/blogs/drafts",
  "Pending Review": "/blogs/pending",
  "Approved": "/blogs",
  "Published": "/blogs/published",
  "Rejected": "/blogs/rejected",
  "Scheduled": "/blogs/scheduled",
  "Archived": "/blogs/archived",
};

function MetricCard({ label, value, icon: Icon, detail }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-ink-soft">{label}</p>
          <p className="mt-2 font-display text-3xl font-bold text-ink">{value}</p>
          {detail && <p className="mt-1 text-xs text-ink-soft">{detail}</p>}
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 shadow-(--shadow-pop)">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="text-sm font-semibold text-ink">{payload[0].value} posts</p>
    </div>
  );
}

function PostsOverTimeChart({ data }) {
  if (!data.length || data.every((item) => item.count === 0)) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-ink-soft">
        No posts have been created in the last 12 months.
      </div>
    );
  }
  const monthLabel = (month) =>
    new Intl.DateTimeFormat("en", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    }).format(new Date(`${month}-01T00:00:00Z`));

  return (
    <ResponsiveContainer width="100%" height={280} minWidth={0} initialDimension={{ width: 320, height: 280 }}>
      <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
        <defs>
          <linearGradient id="blogCreatedFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284c7" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#0284c7" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#e8eef3" strokeDasharray="4 4" />
        <XAxis
          dataKey="month"
          tickFormatter={monthLabel}
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#64748b", fontSize: 12 }}
        />
        <YAxis
          allowDecimals={false}
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#64748b", fontSize: 12 }}
        />
        <Tooltip content={<ChartTooltip />} />
        <Area
          type="monotone"
          dataKey="count"
          name="Posts"
          stroke="#0284c7"
          strokeWidth={2.5}
          fill="url(#blogCreatedFill)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function AuthorCountsChart({ data }) {
  if (!data.length) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-ink-soft">
        No author data yet.
      </div>
    );
  }
  return (
    <ResponsiveContainer
      width="100%"
      height={Math.max(260, data.length * 42)}
      minWidth={0}
      initialDimension={{ width: 320, height: 280 }}
    >
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
      >
        <CartesianGrid horizontal={false} stroke="#e8eef3" strokeDasharray="4 4" />
        <XAxis
          type="number"
          allowDecimals={false}
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#64748b", fontSize: 12 }}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={120}
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#64748b", fontSize: 12 }}
        />
        <Tooltip content={<ChartTooltip />} />
        <Bar dataKey="count" name="Posts" fill="#7c3aed" radius={[0, 7, 7, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export default function BlogAnalytics() {
  const { user } = useAuth();
  const isAdmin = user?.role === "owner";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await blogApi.analytics());
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Could not load blog analytics");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Blog Analytics"
        subtitle={
          isAdmin
            ? "Organization-wide activity for your internal blog."
            : "Your posts and review activity inside the CRM."
        }
      />
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      )}
      {loading ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-28" />
            ))}
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <Skeleton className="h-80" />
            <Skeleton className="h-80" />
          </div>
        </>
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <MetricCard label="Total posts" value={data.total} icon={BookOpen} />
            <MetricCard
              label="Published"
              value={data.statusCounts.Published || 0}
              icon={Eye}
            />
            <MetricCard
              label="Drafts"
              value={data.statusCounts.Draft || 0}
              icon={FileText}
            />
            <MetricCard
              label="Pending review"
              value={data.statusCounts["Pending Review"] || 0}
              icon={Clock3}
            />
            <MetricCard
              label="Rejected"
              value={data.statusCounts.Rejected || 0}
              icon={ThumbsDown}
            />
            <MetricCard
              label="Scheduled"
              value={data.statusCounts.Scheduled || 0}
              icon={CalendarDays}
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="min-w-0 p-5 sm:p-6">
              <div className="mb-4">
                <CardTitle>Posts created over time</CardTitle>
                <p className="mt-1 text-xs text-ink-soft">Monthly totals for the last 12 months.</p>
              </div>
              <PostsOverTimeChart data={data.createdOverTime || []} />
            </Card>

            <Card className="min-w-0 p-5 sm:p-6">
              <div className="mb-4">
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-brand-700" />
                  Posts by author
                </CardTitle>
                <p className="mt-1 text-xs text-ink-soft">
                  {isAdmin ? "Post totals across workspace authors." : "Your post total."}
                </p>
              </div>
              <AuthorCountsChart data={data.authors || []} />
            </Card>

            <Card className="p-5 sm:p-6">
              <CardTitle>Posts by status</CardTitle>
              <div className="mt-4 divide-y divide-line">
                {Object.entries(data.statusCounts).map(([status, count]) => {
                  const to = isAdmin
                    ? STATUS_LINKS[status] || "/blogs"
                    : ["Draft", "Pending Review", "Published", "Rejected"].includes(status)
                      ? STATUS_LINKS[status]
                      : "/blogs/mine";
                  return (
                    <Link
                      key={status}
                      to={to}
                      className="flex items-center justify-between gap-4 py-3 transition hover:text-brand-700"
                    >
                      <BlogStatusBadge status={status} />
                      <span className="font-semibold tabular-nums text-ink">{count}</span>
                    </Link>
                  );
                })}
              </div>
            </Card>

            <Card className="p-5 sm:p-6">
              <CardTitle>Most-used categories</CardTitle>
              {data.categories.length === 0 ? (
                <p className="mt-4 text-sm text-ink-soft">No categorized posts yet.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {data.categories.map((category) => (
                    <div key={category._id}>
                      <div className="mb-1.5 flex justify-between gap-3 text-sm">
                        <span className="truncate text-ink">{category.name}</span>
                        <span className="text-ink-soft">{category.count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-brand-500"
                          style={{
                            width: `${Math.max(
                              6,
                              (category.count / data.categories[0].count) * 100,
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line p-5">
              <div className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-brand-600" />
                <CardTitle>Recent blog activity</CardTitle>
              </div>
              <Link
                to={isAdmin ? "/blogs" : "/blogs/mine"}
                className="rounded-xl border border-line px-3.5 py-2 text-sm font-medium text-ink transition hover:bg-surface-muted"
              >
                View posts
              </Link>
            </div>
            {data.recent.length === 0 ? (
              <p className="p-5 text-sm text-ink-soft">No blog activity yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.recent.map((activity) => (
                  <li
                    key={activity._id}
                    className="flex flex-wrap items-start justify-between gap-3 px-5 py-4"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/blogs/${activity.postId}/edit`}
                        className="font-medium text-ink hover:text-brand-700"
                      >
                        {activity.title}
                      </Link>
                      <p className="mt-1 text-xs text-ink-soft">
                        {activity.actor} · {shortDate(activity.activityAt)} {timeOf(activity.activityAt)}
                      </p>
                      {activity.comment && (
                        <p className="mt-1 whitespace-pre-wrap text-xs text-ink-soft">
                          {activity.comment}
                        </p>
                      )}
                    </div>
                    <BlogStatusBadge status={activity.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
