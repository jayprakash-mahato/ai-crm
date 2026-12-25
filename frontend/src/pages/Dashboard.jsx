import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity as ActivityIcon,
  AlertCircle,
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  FileClock,
  LoaderCircle,
  RefreshCw,
  Target,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Trophy,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDistanceToNow, isValid } from "date-fns";
import { Button, Card, Input, Skeleton } from "../components/ui";
import { DashboardKpiCard } from "../components/dashboard/DashboardKpiCard";
import { SalesInsightsCard } from "../components/dashboard/SalesInsightsCard";
import { analyticsApi } from "../lib/services";
import { currency, shortDate } from "../lib/format";
import { STAGE_STYLES } from "../lib/constants";
import { useAuth } from "../context/AuthContext";
import { cn } from "../lib/utils";

const CHART_COLORS = ["#0284c7", "#7c3aed", "#f59e0b", "#16a34a", "#e11d48"];
const SOURCE_COLORS = ["#0284c7", "#38bdf8", "#7c3aed", "#f59e0b", "#16a34a", "#e11d48"];

const utcDateKey = (date) => date.toISOString().slice(0, 10);

function initialDateRange() {
  const now = new Date();
  return {
    startDate: utcDateKey(
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)),
    ),
    endDate: utcDateKey(now),
  };
}

function ChartEmpty({ children = "No data for this date range." }) {
  return (
    <div className="flex h-64 items-center justify-center rounded-xl bg-surface-muted/40 px-6 text-center text-sm text-ink-soft">
      {children}
    </div>
  );
}

function ChartTooltip({ active, payload, label, valueFormatter = (value) => value }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 shadow-[var(--shadow-pop)]">
      <p className="text-xs font-medium text-ink-soft">{label}</p>
      {payload.map((item) => (
        <p key={item.dataKey} className="text-sm font-semibold text-ink">
          {item.name}: {valueFormatter(item.value)}
        </p>
      ))}
    </div>
  );
}

function PipelineEngagementChart({ data }) {
  if (!data.length || data.every((item) => item.count === 0)) {
    return <ChartEmpty>No leads were created in this date range.</ChartEmpty>;
  }
  return (
    <ResponsiveContainer
      width="100%"
      height={280}
      minWidth={0}
      initialDimension={{ width: 320, height: 280 }}
    >
      <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
        <CartesianGrid vertical={false} stroke="#e8eef3" strokeDasharray="4 4" />
        <XAxis dataKey="stage" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
        <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
        <Tooltip content={<ChartTooltip valueFormatter={(value) => `${value} leads`} />} />
        <Bar dataKey="count" name="Leads" radius={[8, 8, 0, 0]} maxBarSize={54}>
          {data.map((item, index) => (
            <Cell key={item.stage} fill={CHART_COLORS[index % CHART_COLORS.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function RevenueTrendChart({ data }) {
  if (!data.length || data.every((item) => item.revenue === 0)) {
    return <ChartEmpty>No won revenue was updated in this date range.</ChartEmpty>;
  }
  return (
    <ResponsiveContainer
      width="100%"
      height={280}
      minWidth={0}
      initialDimension={{ width: 320, height: 280 }}
    >
      <AreaChart data={data} margin={{ top: 12, right: 12, left: 2, bottom: 4 }}>
        <defs>
          <linearGradient id="wonRevenueFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284c7" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#0284c7" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#e8eef3" strokeDasharray="4 4" />
        <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
        <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} tickFormatter={(value) => currency(value, { compact: true })} />
        <Tooltip content={<ChartTooltip valueFormatter={(value) => currency(value)} />} />
        <Area type="monotone" dataKey="revenue" name="Won revenue" stroke="#0284c7" strokeWidth={2.5} fill="url(#wonRevenueFill)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function SourceChart({ data }) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  if (!total) return <ChartEmpty>No leads were created in this date range.</ChartEmpty>;

  return (
    <div className="grid items-center gap-4 sm:grid-cols-[minmax(150px,1fr)_1fr]">
      <div className="relative mx-auto h-56 w-full max-w-64">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 224, height: 224 }}
        >
          <PieChart>
            <Pie data={data} dataKey="count" nameKey="source" innerRadius={62} outerRadius={92} paddingAngle={2} stroke="none">
              {data.map((item, index) => (
                <Cell key={item.source} fill={SOURCE_COLORS[index % SOURCE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip valueFormatter={(value) => `${value} leads`} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-2xl font-bold text-ink">{total}</span>
          <span className="text-xs text-ink-soft">leads</span>
        </div>
      </div>
      <ul className="space-y-2">
        {data.map((item, index) => (
          <li key={item.source} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-ink-soft">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: SOURCE_COLORS[index % SOURCE_COLORS.length] }} />
              <span className="truncate">{item.source}</span>
            </span>
            <span className="font-semibold text-ink">{item.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TopOpenDeals({ deals }) {
  if (!deals.length) {
    return <ChartEmpty>No open deals yet.</ChartEmpty>;
  }
  return (
    <ul className="divide-y divide-line">
      {deals.map((deal, index) => {
        const style = STAGE_STYLES[deal.status] || STAGE_STYLES.New;
        return (
          <li key={deal._id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-ink-soft">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{deal.name}</p>
              <p className="truncate text-xs text-ink-soft">{deal.company || "No company"}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold text-ink">{currency(deal.value)}</p>
              <span className={cn("text-xs font-medium", style.badge)}>{deal.status}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function RecentActivity({ items }) {
  if (!items.length) {
    return <ChartEmpty>No activity in this date range.</ChartEmpty>;
  }
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => {
        const createdAt = new Date(item.createdAt);
        const elapsed = isValid(createdAt)
          ? formatDistanceToNow(createdAt, { addSuffix: true })
          : shortDate(item.createdAt);
        return (
          <li key={item._id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <ActivityIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-5 text-ink">{item.summary}</p>
              <p className="mt-1 truncate text-xs text-ink-soft">
                {item.actorName} · {item.entityType} · {elapsed}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-72" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-28 rounded-2xl" />)}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-80 rounded-2xl" />)}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const workspaceId =
    typeof user?.ownerId === "object"
      ? user.ownerId?._id
      : user?.ownerId || user?._id;
  const [dateRange, setDateRange] = useState(initialDateRange);
  const [draftRange, setDraftRange] = useState(initialDateRange);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rangeError, setRangeError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoading(true);
      setError("");
      try {
        const response = await analyticsApi.overview(dateRange);
        if (active) setData(response);
      } catch (requestError) {
        if (active) setError(requestError.message || "Could not load dashboard analytics");
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [dateRange, retry]);

  const applyDateRange = (event) => {
    event.preventDefault();
    if (!draftRange.startDate || !draftRange.endDate) {
      setRangeError("Choose both a start and end date.");
      return;
    }
    if (draftRange.startDate > draftRange.endDate) {
      setRangeError("Start date must be on or before end date.");
      return;
    }
    setRangeError("");
    setDateRange({ ...draftRange });
  };

  const kpis = useMemo(() => {
    const stats = data?.stats || {};
    return [
      { label: "Total leads", value: stats.totalLeads ?? 0, hint: "All workspace leads", icon: Users, tint: "bg-sky-50 text-sky-700" },
      { label: "New leads", value: stats.newLeads ?? 0, hint: "Created in range", icon: UserPlus, tint: "bg-violet-50 text-violet-700" },
      { label: "Won deals", value: stats.wonDeals ?? 0, hint: "Updated in range", icon: Trophy, tint: "bg-emerald-50 text-emerald-700" },
      { label: "Lost deals", value: stats.lostDeals ?? 0, hint: "Updated in range", icon: TrendingDown, tint: "bg-rose-50 text-rose-700" },
      { label: "Pipeline value", value: currency(stats.pipelineValue), hint: "Current open deals", icon: Target, tint: "bg-amber-50 text-amber-700" },
      { label: "Revenue won", value: currency(stats.revenueWon), hint: "Won updates in range", icon: CircleDollarSign, tint: "bg-brand-50 text-brand-700" },
    ];
  }, [data]);

  if (loading && !data) return <DashboardSkeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">
            CRM Analytics
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            Welcome back, {user?.name?.split(" ")[0] || "there"}. Here’s your workspace snapshot.
          </p>
        </div>
        <form onSubmit={applyDateRange} className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs font-medium text-ink-soft">
            From (UTC)
            <Input
              type="date"
              value={draftRange.startDate}
              onChange={(event) => setDraftRange((current) => ({ ...current, startDate: event.target.value }))}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-ink-soft">
            To (UTC)
            <Input
              type="date"
              value={draftRange.endDate}
              onChange={(event) => setDraftRange((current) => ({ ...current, endDate: event.target.value }))}
            />
          </label>
          <Button type="submit" disabled={loading}>
            <CalendarDays className="h-4 w-4" /> Apply
          </Button>
        </form>
      </div>

      {rangeError && <p role="alert" className="text-sm text-rose-700">{rangeError}</p>}
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4" />{error}</span>
          <Button type="button" variant="outline" onClick={() => setRetry((current) => current + 1)} loading={loading}>
            <RefreshCw className="h-4 w-4" /> Retry
          </Button>
        </div>
      )}
      {loading && data && (
        <p role="status" className="flex items-center gap-2 text-sm text-ink-soft">
          <LoaderCircle className="h-4 w-4 animate-spin" /> Refreshing analytics…
        </p>
      )}

      {!data && !loading ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <AlertCircle className="h-8 w-8 text-rose-500" />
          <p className="font-semibold text-ink">Analytics are unavailable</p>
          <p className="text-sm text-ink-soft">Retry the request or adjust the selected date range.</p>
          <Button onClick={() => setRetry((current) => current + 1)}>Retry</Button>
        </Card>
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {kpis.map((item) => (
              <DashboardKpiCard key={item.label} {...item} />
            ))}
          </div>

          <SalesInsightsCard
            key={workspaceId || "missing-workspace"}
            workspaceId={workspaceId}
          />

          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="min-w-0 p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="flex items-center gap-2 font-semibold text-ink">
                  <BarChart3 className="h-4 w-4 text-brand-700" /> Pipeline engagement
                </h2>
                <p className="mt-1 text-xs text-ink-soft">Leads created in each stage during the selected range.</p>
              </div>
              <PipelineEngagementChart data={data.charts?.pipelineEngagement || []} />
            </Card>

            <Card className="min-w-0 p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="flex items-center gap-2 font-semibold text-ink">
                  <TrendingUp className="h-4 w-4 text-brand-700" /> Revenue won trend
                </h2>
                <p className="mt-1 text-xs text-ink-soft">Revenue from won deals updated during the selected range.</p>
              </div>
              <RevenueTrendChart data={data.charts?.revenueTrend || []} />
            </Card>

            <Card className="min-w-0 p-5 sm:p-6">
              <div className="mb-4">
                <h2 className="flex items-center gap-2 font-semibold text-ink">
                  <Target className="h-4 w-4 text-brand-700" /> Leads by source
                </h2>
                <p className="mt-1 text-xs text-ink-soft">Source for leads created during the selected range.</p>
              </div>
              <SourceChart data={data.charts?.leadsBySource || []} />
            </Card>

            <Card className="min-w-0 p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 font-semibold text-ink">
                    <Trophy className="h-4 w-4 text-brand-700" /> Top open deals
                  </h2>
                  <p className="mt-1 text-xs text-ink-soft">Highest-value active opportunities.</p>
                </div>
                <Link to="/leads" className="text-sm font-medium text-brand-700 hover:underline">View leads</Link>
              </div>
              <TopOpenDeals deals={data.topOpenDeals || []} />
            </Card>
          </div>

          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-semibold text-ink">
                  <FileClock className="h-4 w-4 text-brand-700" /> Recent activity
                </h2>
                <p className="mt-1 text-xs text-ink-soft">Workspace activity within the selected date range.</p>
              </div>
              <Clock3 className="h-4 w-4 text-ink-soft" />
            </div>
            <RecentActivity items={data.recentActivity || []} />
          </Card>
        </>
      ) : null}
    </div>
  );
}
