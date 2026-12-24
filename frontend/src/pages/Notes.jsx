import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import {
  Plus,
  Search,
  MoreHorizontal,
  Pencil,
  Trash2,
  Pin,
  PinOff,
  StickyNote,
  Link2,
  X,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "../components/common/PageHeader";
import { EmptyState } from "../components/common/EmptyState";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import {
  Button,
  Card,
  Textarea,
  Select,
  Field,
  Badge,
  Dialog,
  Dropdown,
  DropdownItem,
  Spinner,
} from "../components/ui";
import { leadsApi, notesApi } from "../lib/services";
import { relative, shortDate } from "../lib/format";
import { cn } from "../lib/utils";
import { useAuth } from "../context/AuthContext";

// ── StatTile (copied from Leads premium pattern) ───────────────────────────────
function StatTile({ icon: Icon, label, value, tint }) {
  return (
    <Card className="p-4">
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

// ── FilterChip (same shape as Leads' StageChip) ────────────────────────────────
function FilterChip({ label, count, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
        active
          ? "border-transparent bg-brand-600 text-white shadow-sm"
          : "border-line bg-surface text-ink-soft hover:bg-surface-muted hover:text-ink"
      )}
    >
      {label}
      <span
        className={cn(
          "rounded-full px-1.5 text-xs font-semibold",
          active ? "bg-white/20 text-white" : "bg-surface-muted text-ink-soft"
        )}
      >
        {count}
      </span>
    </button>
  );
}

// ── NoteCard ───────────────────────────────────────────────────────────────────
function NoteCard({ note, canDelete, onEdit, onDelete, onTogglePin, pinning }) {
  // Prefer lead over contact for the linked-entity chip
  const entity = note.lead ?? note.contact ?? null;

  return (
    <div
      className={cn(
        "break-inside-avoid relative flex flex-col gap-3 overflow-hidden rounded-2xl bg-surface p-5",
        "border border-line shadow-(--shadow-card) transition hover:shadow-(--shadow-pop)",
        note.pinned && "ring-1 ring-brand-200"
      )}
    >
      {/* Pinned accent strip along the top */}
      {note.pinned && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 rounded-t-2xl bg-linear-to-r from-brand-400 to-brand-600" />
      )}

      {/* Pinned icon badge */}
      {note.pinned && (
        <span className="absolute right-4 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-brand-500">
          <Pin className="h-3.5 w-3.5" aria-label="Pinned" />
        </span>
      )}

      {/* Note content */}
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink pr-6">
        {note.content}
      </p>

      {/* Footer: linked chip + timestamp + actions */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {entity && (
            <Badge className="inline-flex items-center gap-1 bg-brand-50 text-brand-700 border-brand-100 text-xs font-medium max-w-[160px] truncate">
              <Link2 className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {entity.name || (note.lead ? "Linked lead" : "Linked contact")}
              </span>
            </Badge>
          )}
          <div className="text-xs text-ink-soft">
            <p>Created {shortDate(note.createdAt)} · {relative(note.createdAt)}</p>
            <p className="mt-0.5">Updated {shortDate(note.updatedAt || note.createdAt)}</p>
          </div>
        </div>

        {/* Overflow menu */}
        <div onClick={(e) => e.stopPropagation()} className="shrink-0">
          <Dropdown
            trigger={
              <button
                className="rounded-lg p-1.5 text-ink-soft transition hover:bg-surface-muted"
                aria-label="Note options"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            }
          >
            <DropdownItem disabled={pinning} onClick={() => onTogglePin(note)}>
              {note.pinned ? (
                <>
                  <PinOff className="h-4 w-4" /> Unpin
                </>
              ) : (
                <>
                  <Pin className="h-4 w-4" /> Pin
                </>
              )}
            </DropdownItem>
            <DropdownItem onClick={() => onEdit(note)}>
              <Pencil className="h-4 w-4" /> Edit
            </DropdownItem>
            {canDelete && (
              <DropdownItem danger onClick={() => onDelete(note)}>
                <Trash2 className="h-4 w-4" /> Delete
              </DropdownItem>
            )}
          </Dropdown>
        </div>
      </div>
    </div>
  );
}

// ── NoteFormDialog ─────────────────────────────────────────────────────────────
function NoteFormDialog({
  open,
  onClose,
  note,
  leads,
  leadsLoading,
  leadsError,
  onRetryLeads,
  onSaved,
}) {
  const isEditing = Boolean(note);
  const [saveError, setSaveError] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm();

  // Reset form whenever the dialog opens or the note being edited changes
  useEffect(() => {
    if (open) {
      reset({
        content: note?.content ?? "",
        lead: note?.lead?._id ?? "",
        pinned: note?.pinned ?? false,
      });
    }
  }, [open, note, reset]);

  const onSubmit = async (values) => {
    setSaveError("");
    const payload = {
      content: values.content.trim(),
      pinned: Boolean(values.pinned),
      lead: values.lead || null,
    };

    try {
      if (isEditing) {
        await notesApi.update(note._id, payload);
        toast.success("Note updated");
      } else {
        await notesApi.create(payload);
        toast.success("Note created");
      }
      onSaved();
    } catch (err) {
      setSaveError(err.message || "Could not save note");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? "Edit note" : "New note"}
      description={isEditing ? "Update your note below." : "Add a note linked to a lead."}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4 mt-2">
        {/* Content */}
        <Field label="Note" error={errors.content?.message}>
          <Textarea
            rows={6}
            placeholder="Write your note here…"
            {...register("content", { required: "Note content is required." })}
          />
        </Field>

        {/* Lead picker */}
        <Field label="Link to lead">
          <Select disabled={leadsLoading} {...register("lead")}>
            <option value="">No linked lead</option>
            {leads.map((l) => (
              <option key={l._id} value={l._id}>
                {l.name}{l.company ? ` — ${l.company}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        {leadsError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
            <span>{leadsError}</span>
            <Button type="button" size="sm" variant="outline" onClick={onRetryLeads}>
              Retry leads
            </Button>
          </div>
        )}

        {/* Pinned pill toggle */}
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface-muted/40 px-4 py-3 transition hover:bg-surface-muted/70">
          <div className="relative flex-shrink-0">
            <input type="checkbox" className="peer sr-only" {...register("pinned")} />
            {/* Custom pill */}
            <div className="h-5 w-9 rounded-full bg-line transition peer-checked:bg-brand-500" />
            <div className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-surface shadow transition peer-checked:translate-x-4" />
          </div>
          <div>
            <p className="text-sm font-medium text-ink">Pin this note</p>
            <p className="text-xs text-ink-soft">Pinned notes appear at the top of the list.</p>
          </div>
        </label>

        {/* Actions */}
        {saveError && (
          <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
            {saveError}
          </p>
        )}
        <div className="flex gap-3 pt-1">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" loading={isSubmitting}>
            {isEditing ? "Save changes" : "Create note"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────
export default function Notes() {
  const [notes, setNotes] = useState(null);
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState("");
  const [leads, setLeads] = useState([]);
  const [leadsLoading, setLeadsLoading] = useState(true);
  const [leadsError, setLeadsError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    pages: 0,
  });
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [pinning, setPinning] = useState({});
  const requestId = useRef(0);
  const { user } = useAuth();
  const canDelete = user?.role === "owner";

  const loadNotes = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setLoading(true);
    setLoadError("");
    const params = {
      page: pagination.page,
      limit: pagination.limit,
      sortBy: "updatedAt",
      sortOrder: "desc",
      ...(searchQuery.trim() ? { q: searchQuery.trim() } : {}),
      ...(filter === "pinned" ? { isPinned: true } : {}),
      ...(filter === "linked" ? { linked: true } : {}),
      ...(filter === "unlinked" ? { linked: false } : {}),
    };
    try {
      const response = await notesApi.list(params);
      if (currentRequestId !== requestId.current) return;
      const lastPage = Math.max(1, response.pages);
      if (pagination.page > lastPage) {
        setPagination((current) => ({ ...current, page: lastPage }));
        return;
      }
      setNotes(response.notes);
      setPagination((current) => ({
        ...current,
        page: response.page,
        total: response.total,
        pages: response.pages,
      }));
    } catch (error) {
      if (currentRequestId !== requestId.current) return;
      setNotes((current) => current || []);
      setPagination((current) => ({ ...current, total: 0, pages: 0 }));
      setLoadError(error.message || "Could not load notes");
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [filter, pagination.limit, pagination.page, searchQuery]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadNotes();
      return undefined;
    });
    return () => {
      active = false;
      requestId.current += 1;
    };
  }, [loadNotes]);

  const loadSummary = useCallback(async () => {
    try {
      const response = await notesApi.summary();
      setSummary(response.summary);
      setSummaryError("");
    } catch (error) {
      setSummaryError(error.message || "Could not load note summary");
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadSummary);
  }, [loadSummary]);

  const loadLeads = useCallback(async () => {
    setLeadsLoading(true);
    setLeadsError("");
    try {
      const response = await leadsApi.listAll({
        sortBy: "name",
        sortOrder: "asc",
      });
      setLeads(response.leads);
    } catch (error) {
      setLeadsError(error.message || "Could not load lead options");
    } finally {
      setLeadsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadLeads);
  }, [loadLeads]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(search);
      setPagination((current) =>
        current.page === 1 ? current : { ...current, page: 1 },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const kpis = useMemo(() => {
    const list = notes || [];
    return summary || {
      total: pagination.total,
      pinned: list.filter((note) => note.pinned).length,
      linked: list.filter((note) => note.lead || note.contact).length,
      unlinked: list.filter((note) => !note.lead && !note.contact).length,
    };
  }, [notes, pagination.total, summary]);

  const chipCounts = useMemo(() => ({
    all: kpis.total,
    pinned: kpis.pinned,
    linked: kpis.linked,
    unlinked: kpis.unlinked,
  }), [kpis]);

  const isActive = search.trim() || filter !== "all";
  const leadById = useMemo(
    () => new Map(leads.map((lead) => [lead._id, lead])),
    [leads],
  );
  const filtered = useMemo(
    () =>
      (notes || []).map((note) => ({
        ...note,
        lead: note.lead
          ? leadById.get(note.lead._id) || note.lead
          : null,
      })),
    [leadById, notes],
  );

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (note) => {
    setEditing(note);
    setFormOpen(true);
  };
  const handleSaved = () => {
    setFormOpen(false);
    void loadNotes();
    void loadSummary();
  };

  const handleTogglePin = async (note) => {
    if (pinning[note._id]) return;
    const nextPinned = !note.pinned;
    setPinning((current) => ({ ...current, [note._id]: true }));
    setNotes((current) =>
      (current || []).map((item) =>
        item._id === note._id
          ? { ...item, pinned: nextPinned, isPinned: nextPinned }
          : item,
      ),
    );
    setSummary((current) =>
      current
        ? {
            ...current,
            pinned: Math.max(0, current.pinned + (nextPinned ? 1 : -1)),
          }
        : current,
    );
    try {
      await notesApi.update(note._id, { pinned: nextPinned });
      if (filter === "pinned" && !nextPinned) void loadNotes();
    } catch (err) {
      setNotes((current) =>
        (current || []).map((item) =>
          item._id === note._id
            ? { ...item, pinned: note.pinned, isPinned: note.pinned }
            : item,
        ),
      );
      setSummary((current) =>
        current
          ? {
              ...current,
              pinned: Math.max(0, current.pinned + (nextPinned ? -1 : 1)),
            }
          : current,
      );
      toast.error(err.message || "Could not update note");
    } finally {
      setPinning((current) => ({ ...current, [note._id]: false }));
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await notesApi.remove(toDelete._id);
      toast.success("Note deleted");
      setToDelete(null);
      void loadNotes();
      void loadSummary();
    } catch (err) {
      toast.error(err.message || "Could not delete note");
    } finally {
      setDeleting(false);
    }
  };

  const clearAll = () => {
    setSearch("");
    setSearchQuery("");
    setFilter("all");
    setPagination((current) => ({ ...current, page: 1 }));
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Page header */}
      <PageHeader title="Notes" subtitle="Capture context across your deals and contacts.">
        <Button onClick={openNew}>
          <Plus className="h-4 w-4" /> New note
        </Button>
      </PageHeader>

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          icon={StickyNote}
          tint="bg-brand-50 text-brand-600"
          label="Total notes"
          value={kpis.total}
        />
        <StatTile
          icon={Pin}
          tint="bg-amber-50 text-amber-600"
          label="Pinned"
          value={kpis.pinned}
        />
        <StatTile
          icon={Link2}
          tint="bg-sky-50 text-sky-600"
          label="Linked"
          value={kpis.linked}
        />
        <StatTile
          icon={FileText}
          tint="bg-slate-50 text-slate-500"
          label="Unlinked"
          value={kpis.unlinked}
        />
      </div>

      {/* Toolbar */}
      <Card className="space-y-4 p-4">
        {/* Search row */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes…"
            className="h-10 w-full rounded-xl border border-line bg-surface pl-10 pr-4 text-sm text-ink placeholder:text-ink-soft/60 transition focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>

        {/* Quick-filter chips + result count */}
        <div className="flex flex-wrap items-center gap-2">
          <FilterChip
            label="All"
            count={chipCounts.all}
            active={filter === "all"}
            onClick={() => setFilter("all")}
          />
          <FilterChip
            label="Pinned"
            count={chipCounts.pinned}
            active={filter === "pinned"}
            onClick={() => setFilter("pinned")}
          />
          <FilterChip
            label="Linked"
            count={chipCounts.linked}
            active={filter === "linked"}
            onClick={() => setFilter("linked")}
          />
          <FilterChip
            label="Unlinked"
            count={chipCounts.unlinked}
            active={filter === "unlinked"}
            onClick={() => setFilter("unlinked")}
          />

          <div className="ml-auto flex items-center gap-3">
            {isActive && (
              <button
                onClick={clearAll}
                className="inline-flex items-center gap-1 text-sm font-medium text-ink-soft transition hover:text-ink"
              >
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            )}
            <span className="text-sm text-ink-soft">
              Showing{" "}
              <span className="font-semibold text-ink">
                {filtered.length
                  ? (pagination.page - 1) * pagination.limit + filtered.length
                  : 0}
              </span>{" "}
              of {pagination.total}
            </span>
          </div>
        </div>
      </Card>

      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <span>{loadError}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadNotes()} loading={loading}>
            Retry
          </Button>
        </div>
      )}
      {summaryError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <span>{summaryError}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadSummary()}>
            Retry summary
          </Button>
        </div>
      )}
      {loading && notes !== null && (
        <div role="status" className="flex items-center gap-2 text-sm text-ink-soft">
          <Spinner className="p-0" /> Updating notes…
        </div>
      )}

      {/* Masonry grid / loading / empty */}
      {notes === null ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={StickyNote}
          title={isActive ? "No notes match" : "No notes yet"}
          description={
            isActive
              ? "Try adjusting your search or filters."
              : "Start capturing context for your leads and deals."
          }
          action={
            !isActive ? (
              <Button onClick={openNew}>
                <Plus className="h-4 w-4" /> New note
              </Button>
            ) : undefined
          }
        />
      ) : (
        /* Masonry via CSS columns */
        <div className="columns-1 sm:columns-2 xl:columns-3 gap-4 *:mb-4">
          {filtered.map((note) => (
            <NoteCard
              key={note._id}
              note={note}
              canDelete={canDelete}
              pinning={!!pinning[note._id]}
              onEdit={openEdit}
              onDelete={setToDelete}
              onTogglePin={handleTogglePin}
            />
          ))}
        </div>
      )}

      {pagination.total > 0 && (
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            Rows
            <Select
              value={pagination.limit}
              onChange={(event) =>
                setPagination((current) => ({
                  ...current,
                  limit: Number(event.target.value),
                  page: 1,
                }))
              }
              className="w-20"
            >
              {[12, 24, 48, 100].map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </Select>
          </label>
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={pagination.page <= 1 || loading}
              onClick={() =>
                setPagination((current) => ({ ...current, page: current.page - 1 }))
              }
            >
              Previous
            </Button>
            <span className="min-w-24 text-center text-sm text-ink-soft">
              Page {pagination.page} of {pagination.pages}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={pagination.page >= pagination.pages || loading}
              onClick={() =>
                setPagination((current) => ({ ...current, page: current.page + 1 }))
              }
            >
              Next
            </Button>
          </div>
        </Card>
      )}

      {/* New / Edit dialog */}
      <NoteFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        note={editing}
        leads={leads}
        leadsLoading={leadsLoading}
        leadsError={leadsError}
        onRetryLeads={() => void loadLeads()}
        onSaved={handleSaved}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Delete this note?"
        description="This note will be permanently removed and cannot be recovered."
        confirmLabel="Delete note"
      />
    </div>
  );
}
