import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  useDroppable,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Sparkles, GripVertical, Building2, TrendingUp, Layers, Target, DollarSign } from "lucide-react";
import { PageHeader } from "../components/common/PageHeader";
import { Spinner, Avatar, Badge, Button, Card } from "../components/ui";
import { leadsApi, aiApi } from "../lib/services";
import { currency } from "../lib/format";
import { PIPELINE_STAGES, STAGE_STYLES, PRIORITY_STYLES } from "../lib/constants";
import { cn } from "../lib/utils";
import { toast } from "sonner";

/* Group a flat lead list into { stage: Lead[] } buckets. */
const toBoard = (leads) => {
  const board = Object.fromEntries(PIPELINE_STAGES.map((s) => [s, []]));
  for (const lead of leads) {
    const stage = lead.stage || lead.status;
    (board[stage] || board.New).push(lead);
  }
  for (const stage of PIPELINE_STAGES) {
    board[stage].sort(
      (a, b) =>
        (a.order ?? 0) - (b.order ?? 0) ||
        new Date(a.updatedAt) - new Date(b.updatedAt) ||
        String(a._id).localeCompare(String(b._id)),
    );
  }
  return board;
};

const findStage = (board, id) => {
  if (PIPELINE_STAGES.includes(id)) return id;
  return PIPELINE_STAGES.find((stage) =>
    board[stage].some((lead) => lead._id === id),
  );
};

const dropLead = (original, activeId, overId, targetStage) => {
  const sourceStage = findStage(original, activeId);
  const lead = original[sourceStage]?.find((item) => item._id === activeId);
  if (!sourceStage || !targetStage || !lead || activeId === overId) return original;

  const sourceItems = original[sourceStage].filter((item) => item._id !== activeId);
  const targetItems =
    sourceStage === targetStage
      ? sourceItems
      : original[targetStage].filter((item) => item._id !== activeId);
  const overIndex =
    overId === targetStage
      ? -1
      : targetItems.findIndex((item) => item._id === overId);
  const insertAt = overIndex < 0 ? targetItems.length : overIndex;
  targetItems.splice(insertAt, 0, {
    ...lead,
    status: targetStage,
    stage: targetStage,
  });

  return {
    ...original,
    [sourceStage]: sourceItems,
    [targetStage]: targetItems,
  };
};

const changedPositions = (original, next) => {
  const previous = new Map();
  for (const stage of PIPELINE_STAGES) {
    original[stage].forEach((lead, order) => {
      previous.set(lead._id, { status: stage, order });
    });
  }

  const updates = [];
  for (const stage of PIPELINE_STAGES) {
    next[stage].forEach((lead, order) => {
      const before = previous.get(lead._id);
      if (before && (before.status !== stage || before.order !== order)) {
        updates.push({ id: lead._id, status: stage, order });
      }
    });
  }
  return updates;
};

export default function Pipeline() {
  const [board, setBoard] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const originalBoard = useRef(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await leadsApi.listAll({
        sortBy: "order",
        sortOrder: "asc",
      });
      setBoard(toBoard(response.leads));
    } catch (error) {
      setLoadError(error.message || "Could not load the sales pipeline");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadBoard);
  }, [loadBoard]);

  if (loading && !board) return <Spinner />;
  if (!board && loadError) {
    return (
      <div className="space-y-4">
        <PageHeader title="Pipeline" subtitle="Your sales pipeline could not be loaded." />
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {loadError}
        </div>
        <Button type="button" onClick={() => void loadBoard()} loading={loading}>
          Try again
        </Button>
      </div>
    );
  }
  if (!board) return <Spinner />;

  const activeLead = activeId
    ? Object.values(board).flat().find((l) => l._id === activeId)
    : null;

  /* Drag-over previews update local state only; the database is untouched. */
  const handleDragOver = ({ active, over }) => {
    if (!over || saving) return;

    setBoard((prev) => {
      const from = findStage(prev, active.id);
      const to = findStage(prev, over.id);
      if (!from || !to || from === to) return prev;

      const fromItems = [...prev[from]];
      const toItems = [...prev[to]];
      const idx = fromItems.findIndex((l) => l._id === active.id);
      if (idx === -1) return prev;
      const [moved] = fromItems.splice(idx, 1);
      const previewLead = { ...moved, status: to, stage: to };
      // Insert near the hovered card (or append if hovering the column).
      const overIdx = toItems.findIndex((l) => l._id === over.id);
      toItems.splice(overIdx === -1 ? toItems.length : overIdx, 0, previewLead);
      return { ...prev, [from]: fromItems, [to]: toItems };
    });
  };

  /* Persist once after a successful drop; restore the snapshot if it fails. */
  const handleDragEnd = async ({ active, over }) => {
    const previous = originalBoard.current;
    originalBoard.current = null;
    setActiveId(null);
    if (!previous) return;
    if (!over) {
      setBoard(previous);
      return;
    }

    const targetStage = findStage(previous, over.id);
    const next = dropLead(previous, active.id, over.id, targetStage);
    const updates = changedPositions(previous, next);
    setBoard(next);
    if (updates.length === 0) return;

    setSaving(true);
    setSaveError("");
    try {
      await leadsApi.reorder(updates);
    } catch (error) {
      setBoard(previous);
      const message = error.message || "Could not save the pipeline. Changes were reverted.";
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  /* ── KPI computations ─────────────────────────────────────────────── */
  const allLeads = Object.values(board).flat();
  const totalValue = allLeads.reduce((s, l) => s + (l.value || 0), 0);
  const openDeals = allLeads.filter((l) => l.status !== "Won" && l.status !== "Lost");
  const wonLeads = allLeads.filter((l) => l.status === "Won");
  const wonValue = wonLeads.reduce((s, l) => s + (l.value || 0), 0);
  const closedCount = wonLeads.length + (board.Lost?.length || 0);
  const winRate = closedCount > 0 ? Math.round((wonLeads.length / closedCount) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pipeline"
        subtitle={`${allLeads.length} leads · ${currency(totalValue, { compact: true })} in play`}
      />
      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <span>{loadError}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadBoard()} loading={loading}>
            Retry
          </Button>
        </div>
      )}
      {saveError && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {saveError}
        </div>
      )}
      {saving && (
        <div role="status" className="flex items-center gap-2 text-sm text-ink-soft">
          <Spinner className="p-0" /> Saving pipeline changes…
        </div>
      )}

      {/* KPI summary strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          icon={DollarSign}
          tint="bg-brand-50 text-brand-600"
          label="Total pipeline"
          value={currency(totalValue, { compact: true })}
        />
        <StatTile
          icon={Layers}
          tint="bg-sky-50 text-sky-600"
          label="Open deals"
          value={openDeals.length}
        />
        <StatTile
          icon={Target}
          tint="bg-emerald-50 text-emerald-600"
          label="Won value"
          value={currency(wonValue, { compact: true })}
        />
        <StatTile
          icon={TrendingUp}
          tint="bg-violet-50 text-violet-600"
          label="Win rate"
          value={`${winRate}%`}
        />
      </div>

      {allLeads.length === 0 && (
        <Card className="flex flex-col items-center gap-2 p-6 text-center sm:flex-row sm:justify-between sm:text-left">
          <div>
            <p className="font-semibold text-ink">Your pipeline is ready</p>
            <p className="mt-1 text-sm text-ink-soft">Add a lead to start tracking opportunities by stage.</p>
          </div>
          <Link
            to="/leads"
            className="inline-flex h-10 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white transition hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            Add a lead
          </Link>
        </Card>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={({ active }) => {
          if (saving) return;
          originalBoard.current = board;
          setSaveError("");
          setActiveId(active.id);
        }}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={() => {
          if (originalBoard.current) setBoard(originalBoard.current);
          originalBoard.current = null;
          setActiveId(null);
        }}
      >
        <div
          role="region"
          aria-label="Sales pipeline board"
          className="no-scrollbar flex gap-4 overflow-x-auto pb-4"
        >
          {PIPELINE_STAGES.map((stage) => (
            <Column key={stage} stage={stage} leads={board[stage]} disabled={saving} />
          ))}
        </div>

        <DragOverlay>
          {activeLead ? <LeadCard lead={activeLead} overlay /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

/* ── KPI stat tile (matches Leads page pattern) ─────────────────────── */
function StatTile({ icon: Icon, label, value, tint }) {
  return (
    <Card className="p-4 transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-3">
        <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl", tint)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs text-ink-soft">{label}</p>
          <p className="font-display text-lg font-bold text-ink">{value}</p>
        </div>
      </div>
    </Card>
  );
}

/* ── Column ─────────────────────────────────────────────────────────── */
function Column({ stage, leads, disabled }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const style = STAGE_STYLES[stage];
  const value = leads.reduce((s, l) => s + (l.value || 0), 0);

  return (
    <div className="flex w-[85vw] max-w-80 shrink-0 flex-col">
      {/* Colored top accent bar */}
      <div className={cn("mb-2 h-1 w-full rounded-full", style.bar)} />

      {/* Column header */}
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className={cn("h-2.5 w-2.5 rounded-full", style.dot)} />
          <h3 className="text-sm font-semibold text-ink">{stage}</h3>
          <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-ink-soft shadow-sm border border-line">
            {leads.length}
          </span>
        </div>
        <span className="text-xs font-medium text-ink-soft">
          {currency(value, { compact: true })}
        </span>
      </div>

      {/* Droppable column body */}
      <div
        ref={setNodeRef}
        className={cn(
          "flex min-h-[60vh] flex-1 flex-col gap-3 rounded-3xl border-2 border-dashed border-transparent bg-surface-muted/60 p-3 transition",
          isOver && "border-brand-300 bg-brand-50/60"
        )}
      >
        <SortableContext
          items={leads.map((l) => l._id)}
          strategy={verticalListSortingStrategy}
        >
          {leads.map((lead) => (
            <SortableCard key={lead._id} lead={lead} disabled={disabled} />
          ))}
        </SortableContext>
        {leads.length === 0 && (
          <p className="mt-6 text-center text-xs text-ink-soft">
            {isOver ? "Drop lead here" : "No leads in this stage"}
          </p>
        )}
      </div>
    </div>
  );
}

/* ── Sortable card wrapper ──────────────────────────────────────────── */
function SortableCard({ lead, disabled }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: lead._id, disabled });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && "opacity-40")}
    >
      <LeadCard lead={lead} dragHandle={{ attributes, listeners }} />
    </div>
  );
}

/* ── Card UI ────────────────────────────────────────────────────────── */
function LeadCard({ lead, dragHandle, overlay }) {
  const [suggesting, setSuggesting] = useState(false);

  // AI: suggest the next best action / priority for this lead.
  const suggest = async (e) => {
    e.stopPropagation();
    setSuggesting(true);
    try {
      const res = await aiApi.leadSummary({ leadId: lead._id });
      toast(`AI suggestion for ${lead.name}`, {
        description: `${res.nextBestAction} (suggested priority: ${res.suggestedPriority})`,
        duration: 7000,
      });
    } catch (err) {
      toast.error(err.message || "AI unavailable");
    } finally {
      setSuggesting(false);
    }
  };

  return (
    <div
      className={cn(
        "group rounded-2xl border border-line/70 bg-surface p-3.5 shadow-[var(--shadow-soft)] transition duration-200",
        overlay ? "shadow-[var(--shadow-pop)] rotate-2" : "hover:shadow-[var(--shadow-card)]"
      )}
    >
      {/* Name / company row + drag handle */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Avatar name={lead.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{lead.name}</p>
            <p className="flex items-center gap-1 truncate text-xs text-ink-soft">
              <Building2 className="h-3 w-3 shrink-0" />
              {lead.company || "—"}
            </p>
          </div>
        </div>
        {dragHandle && (
          <button
            {...dragHandle.attributes}
            {...dragHandle.listeners}
            className="cursor-grab rounded-md p-1 text-ink-soft/60 transition hover:bg-surface-muted hover:text-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 active:cursor-grabbing"
            aria-label={`Drag ${lead.name}`}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Value + priority */}
      <div className="mt-3 flex items-center justify-between">
        <span className="text-sm font-bold text-ink">{currency(lead.estimatedValue ?? lead.value)}</span>
        <Badge className={PRIORITY_STYLES[lead.priority]}>{lead.priority}</Badge>
      </div>

      {/* AI suggest button — appears on hover, hidden in DragOverlay */}
      {!overlay && (
        <button
          onClick={suggest}
          disabled={suggesting}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-50 py-2 text-xs font-medium text-brand-700 transition hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-60 sm:py-1.5 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
        >
          <Sparkles className={cn("h-3.5 w-3.5", suggesting && "animate-pulse")} />
          {suggesting ? "Thinking…" : "AI suggest next step"}
        </button>
      )}
    </div>
  );
}
