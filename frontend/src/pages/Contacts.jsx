import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useForm } from "react-hook-form";
import {
  Plus,
  Search,
  MoreHorizontal,
  Pencil,
  Trash2,
  Mail,
  Phone,
  Building2,
  Star,
  Contact2,
  Tag,
  X,
  LayoutGrid,
  Table2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "../components/common/PageHeader";
import { EmptyState } from "../components/common/EmptyState";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { ContactDetailDrawer } from "../components/contacts/ContactDetailDrawer";
import {
  Button,
  Card,
  Input,
  Textarea,
  Field,
  Badge,
  Avatar,
  Dialog,
  Dropdown,
  DropdownItem,
  Select,
  Spinner,
} from "../components/ui";
import { contactsApi } from "../lib/services";
import { cn } from "../lib/utils";
import { useAuth } from "../context/AuthContext";

/* ─── useFlip ─────────────────────────────────────────────────────────────────
   FLIP animation: when the ordered list changes (e.g. a contact is starred and
   floats to the top), smoothly slide each card from its previous position to
   its new one. Reads element rects before/after the reorder and animates the
   inverse transform to zero. Respects prefers-reduced-motion.
   ──────────────────────────────────────────────────────────────────────────── */
function useFlip(dep) {
  const containerRef = useRef(null);
  const prevRects = useRef(new Map());

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const nodes = Array.from(el.querySelectorAll("[data-flip-id]"));

    // Measure all new positions first, before applying any transforms.
    const nextRects = new Map();
    nodes.forEach((n) => nextRects.set(n.dataset.flipId, n.getBoundingClientRect()));

    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (!reduce) {
      nodes.forEach((n) => {
        const oldRect = prevRects.current.get(n.dataset.flipId);
        const newRect = nextRects.get(n.dataset.flipId);
        if (!oldRect) return; // newly added card — no slide-in
        const dx = oldRect.left - newRect.left;
        const dy = oldRect.top - newRect.top;
        if (dx || dy) {
          n.animate(
            [
              { transform: `translate(${dx}px, ${dy}px)` },
              { transform: "translate(0px, 0px)" },
            ],
            { duration: 350, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
          );
        }
      });
    }

    prevRects.current = nextRects;
  }, [dep]);

  return containerRef;
}

/* ─── Contacts page ──────────────────────────────────────────────────────────
   Full CRUD management: KPI strip, tag chip filter bar, card/table views,
   server-side filtering and pagination, contact drawer, add/edit dialog,
   and delete confirmation.
   ──────────────────────────────────────────────────────────────────────────── */
export default function Contacts() {
  const [contacts, setContacts] = useState(null);
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [filters, setFilters] = useState({
    search: "",
    tag: "",
    favorite: false,
  });
  const [searchText, setSearchText] = useState("");
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    pages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState("grid"); // "grid" | "table"
  const requestId = useRef(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);   // contact being edited
  const [selected, setSelected] = useState(null); // contact open in drawer
  const [toDelete, setToDelete] = useState(null); // contact pending deletion
  const [deleting, setDeleting] = useState(false);
  const [favLoading, setFavLoading] = useState({}); // { [id]: bool }
  const { user } = useAuth();
  const canDelete = user?.role === "owner";

  const load = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setLoading(true);
    setLoadError("");
    try {
      const response = await contactsApi.list({
        page: pagination.page,
        limit: pagination.limit,
        ...(filters.search ? { q: filters.search } : {}),
        ...(filters.tag ? { tags: filters.tag } : {}),
        ...(filters.favorite ? { isFavorite: true } : {}),
        sortBy: "name",
        sortOrder: "asc",
      });
      if (currentRequestId !== requestId.current) return;
      const lastPage = Math.max(1, response.pages);
      if (pagination.page > lastPage) {
        setPagination((current) => ({ ...current, page: lastPage }));
        return;
      }
      setContacts(response.contacts);
      setPagination((current) => ({
        ...current,
        page: response.page,
        total: response.total,
        pages: response.pages,
      }));
    } catch (error) {
      if (currentRequestId !== requestId.current) return;
      setContacts((current) => current || []);
      setPagination((current) => ({ ...current, total: 0, pages: 0 }));
      setLoadError(error.message || "Could not load contacts");
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [filters, pagination.limit, pagination.page]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return load();
      return undefined;
    });
    return () => {
      active = false;
      requestId.current += 1;
    };
  }, [load]);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const response = await contactsApi.summary();
      setSummary(response.summary);
      setSummaryError("");
    } catch (error) {
      setSummaryError(error.message || "Could not load contact summary");
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadSummary);
  }, [loadSummary]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) =>
        current.search === searchText
          ? current
          : { ...current, search: searchText },
      );
      setPagination((current) =>
        current.page === 1 ? current : { ...current, page: 1 },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  // ── Derived data ────────────────────────────────────────────────────

  const allTags = summary?.tags || [];
  const kpis = useMemo(() => {
    const pageContacts = contacts || [];
    return summary?.stats || {
      total: pagination.total,
      favorites: pageContacts.filter((contact) => contact.favorite).length,
      companies: new Set(pageContacts.map((contact) => contact.company).filter(Boolean)).size,
      tagged: pageContacts.filter((contact) => (contact.tags || []).length > 0).length,
    };
  }, [contacts, pagination.total, summary]);

  const filtered = useMemo(() => contacts || [], [contacts]);

  const ordered = useMemo(
    () => [...filtered].sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0)),
    [filtered]
  );

  const filtersActive = filters.search || filters.tag || filters.favorite;

  // FLIP refs — animate cards/rows sliding to their new position on reorder.
  const gridRef = useFlip(ordered);
  const tableRef = useFlip(ordered);

  // ── Handlers ──────────────────────────────────────────────────────

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (contact) => {
    setSelected(null);
    setEditing(contact);
    setFormOpen(true);
  };

  const handleSaved = () => {
    void load();
    void loadSummary();
  };

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const toggleFavorite = async (e, contact) => {
    e.stopPropagation();
    if (favLoading[contact._id]) return;
    const next = !contact.favorite;
    setFavLoading((prev) => ({ ...prev, [contact._id]: true }));
    setContacts((prev) =>
      (prev || []).map((c) => (c._id === contact._id ? { ...c, favorite: next } : c))
    );
    try {
      await contactsApi.update(contact._id, { favorite: next });
      setSummary((current) =>
        current
          ? {
              ...current,
              stats: {
                ...current.stats,
                favorites: Math.max(0, current.stats.favorites + (next ? 1 : -1)),
              },
            }
          : current,
      );
      if (filters.favorite && !next) void load();
    } catch (err) {
      setContacts((prev) =>
        (prev || []).map((c) =>
          c._id === contact._id ? { ...c, favorite: !next } : c
        )
      );
      toast.error(err?.message || "Could not update favorite");
    } finally {
      setFavLoading((prev) => ({ ...prev, [contact._id]: false }));
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await contactsApi.remove(toDelete._id);
      toast.success("Contact removed");
      setToDelete(null);
      setSelected(null);
      void load();
      void loadSummary();
    } catch (err) {
      toast.error(err?.message || "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Page header ── */}
      <PageHeader
        title="Contacts"
        subtitle="Your people and professional relationships."
      >
        <Button onClick={openNew}>
          <Plus className="h-4 w-4" /> Add contact
        </Button>
      </PageHeader>

      {/* ── KPI strip ── */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          icon={Users}
          tint="bg-brand-50 text-brand-600"
          label="Total contacts"
          value={kpis.total}
        />
        <StatTile
          icon={Star}
          tint="bg-amber-50 text-amber-500"
          label="Favorites"
          value={kpis.favorites}
        />
        <StatTile
          icon={Building2}
          tint="bg-sky-50 text-sky-600"
          label="Companies"
          value={kpis.companies}
        />
        <StatTile
          icon={Tag}
          tint="bg-violet-50 text-violet-600"
          label="Tagged"
          value={kpis.tagged}
        />
      </div>

      {/* ── Toolbar Card ── */}
      <Card className="space-y-4 p-4">
        {/* Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search by name, email, or company…"
            className="h-10 w-full rounded-xl border border-line bg-surface pl-10 pr-4 text-sm text-ink placeholder:text-ink-soft/60 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition"
          />
        </div>

        {/* Tag chips + meta row */}
        <div className="flex flex-wrap items-center gap-2">
          {/* "All" chip */}
          <TagChip
            label="All"
            count={kpis.total}
            active={!filters.tag && !filters.favorite}
            onClick={() => {
              updateFilter("tag", "");
              updateFilter("favorite", false);
            }}
          />
          <TagChip
            label="Favorites"
            count={kpis.favorites}
            active={filters.favorite}
            onClick={() => {
              updateFilter("favorite", !filters.favorite);
              updateFilter("tag", "");
            }}
          />
          {/* One chip per unique tag */}
          {allTags.map(({ label, count }) => (
            <TagChip
              key={label}
              label={label}
              count={count}
              active={filters.tag === label}
              onClick={() => {
                updateFilter("tag", filters.tag === label ? "" : label);
                updateFilter("favorite", false);
              }}
            />
          ))}

          {/* Right-aligned controls */}
          <div className="ml-auto flex items-center gap-3">
            {filtersActive && (
              <button
                onClick={() => {
                  setSearchText("");
                  setFilters({ search: "", tag: "", favorite: false });
                  setPagination((current) => ({ ...current, page: 1 }));
                }}
                className="inline-flex items-center gap-1 text-sm font-medium text-ink-soft transition hover:text-ink"
              >
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            )}
            <span className="text-sm text-ink-soft">
              Showing{" "}
              <span className="font-semibold text-ink">
                {filtered.length ? (pagination.page - 1) * pagination.limit + filtered.length : 0}
              </span>{" "}
              of {pagination.total}
            </span>
            <ViewToggle view={view} onChange={setView} />
          </div>
        </div>
      </Card>

      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <span>{loadError}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void load()} loading={loading}>
            Retry
          </Button>
        </div>
      )}
      {summaryError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <span>{summaryError}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadSummary()} loading={summaryLoading}>
            Retry summary
          </Button>
        </div>
      )}
      {loading && contacts !== null && (
        <div role="status" className="flex items-center gap-2 text-sm text-ink-soft">
          <Spinner className="p-0" /> Updating contacts…
        </div>
      )}

      {/* ── Results — loading / empty / grid / table ── */}
      {contacts === null ? (
        <div className="flex items-center justify-center py-20">
          <Spinner />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Contact2}
          title={filtersActive ? "No contacts match" : "No contacts yet"}
          description={
            filtersActive
              ? "Try different search terms or clear the tag filter."
              : "Add your first contact to start building your network."
          }
          action={
            !filtersActive ? (
              <Button onClick={openNew}>
                <Plus className="h-4 w-4" /> Add contact
              </Button>
            ) : null
          }
        />
      ) : view === "grid" ? (
        /* ── Card grid view ── */
        <div ref={gridRef} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {ordered.map((contact) => (
            <ContactCard
              key={contact._id}
              contact={contact}
              flipId={contact._id}
              favLoading={!!favLoading[contact._id]}
              canDelete={canDelete}
              onToggleFavorite={toggleFavorite}
              onOpen={() => setSelected(contact)}
              onEdit={() => openEdit(contact)}
              onDelete={() => setToDelete(contact)}
            />
          ))}
        </div>
      ) : (
        /* ── Table view ── */
        <Card className="overflow-hidden">
          <div
            className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500/40"
            role="region"
            aria-label="Contacts table. Scroll horizontally to see all columns."
            tabIndex={0}
          >
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-line bg-surface-muted/40">
                <tr className="text-left text-xs uppercase tracking-wide text-ink-soft">
                  <th className="px-6 py-3.5 font-medium">Contact</th>
                  <th className="px-6 py-3.5 font-medium">Title</th>
                  <th className="px-6 py-3.5 font-medium">Tags</th>
                  <th className="px-6 py-3.5 font-medium">Email</th>
                  <th className="px-6 py-3.5 font-medium">Phone</th>
                  <th className="px-6 py-3.5 w-24" />
                </tr>
              </thead>
              <tbody ref={tableRef}>
                {ordered.map((contact) => (
                  <ContactTableRow
                    key={contact._id}
                    contact={contact}
                    flipId={contact._id}
                    favLoading={!!favLoading[contact._id]}
                    canDelete={canDelete}
                    onToggleFavorite={toggleFavorite}
                    onOpen={() => setSelected(contact)}
                    onEdit={() => openEdit(contact)}
                    onDelete={() => setToDelete(contact)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {pagination.total > 0 && (
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            Rows
            <Select
              value={pagination.limit}
              onChange={(event) => {
                setPagination((current) => ({
                  ...current,
                  limit: Number(event.target.value),
                  page: 1,
                }));
              }}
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

      {/* ── Detail Drawer ── */}
      <ContactDetailDrawer
        open={Boolean(selected)}
        contact={selected}
        onClose={() => setSelected(null)}
        onEdit={() => openEdit(selected)}
        onDelete={() => setToDelete(selected)}
        canDelete={canDelete}
      />

      {/* ── Add / Edit Dialog ── */}
      <ContactFormDialog
        open={formOpen}
        contact={editing}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
      />

      {/* ── Delete confirmation ── */}
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Remove this contact?"
        description={`"${toDelete?.name}" will be permanently deleted and cannot be recovered.`}
        confirmLabel="Remove contact"
      />
    </div>
  );
}

/* ─── StatTile ───────────────────────────────────────────────────────────────
   KPI card: tinted icon square + label + large value.
   Copied from Leads' StatTile pattern.
   ──────────────────────────────────────────────────────────────────────────── */
function StatTile({ icon: Icon, label, value, tint }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
            tint
          )}
        >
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

/* ─── TagChip ────────────────────────────────────────────────────────────────
   Quick-filter pill for a single tag. Copied from Leads' StageChip pattern.
   ──────────────────────────────────────────────────────────────────────────── */
function TagChip({ label, count, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
        active
          ? "border-transparent bg-brand-600 text-white shadow-sm"
          : "border-line bg-surface text-ink-soft hover:text-ink hover:bg-surface-muted"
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

/* ─── ViewToggle ─────────────────────────────────────────────────────────────
   Segmented Table2 / LayoutGrid icon toggle. Copied from Leads.
   ──────────────────────────────────────────────────────────────────────────── */
function ViewToggle({ view, onChange }) {
  const options = [
    { value: "grid", icon: LayoutGrid, label: "Card view" },
    { value: "table", icon: Table2, label: "Table view" },
  ];
  return (
    <div className="flex items-center gap-1 rounded-full border border-line bg-surface-muted p-1">
      {options.map(({ value, icon: Icon, label }) => (
        <button
          key={value}
          onClick={() => onChange(value)}
          title={label}
          aria-label={label}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full transition",
            view === value
              ? "bg-surface text-ink shadow-sm"
              : "text-ink-soft hover:text-ink"
          )}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
}

/* ─── ContactCard ────────────────────────────────────────────────────────────
   Single premium contact tile for the card grid view.
   Shows avatar, name, title/company, favorite toggle, tags, email/phone.
   ──────────────────────────────────────────────────────────────────────────── */
function ContactCard({
  contact,
  flipId,
  favLoading,
  canDelete,
  onToggleFavorite,
  onOpen,
  onEdit,
  onDelete,
}) {
  return (
    <div
      data-flip-id={flipId}
      onClick={onOpen}
      className="relative cursor-pointer rounded-2xl border border-line bg-surface p-5 shadow-(--shadow-card) transition-all duration-200 hover:-translate-y-0.5 hover:shadow-(--shadow-pop)"
    >
      {/* Favorite star — top right, stopPropagation so card click doesn't fire */}
      <button
        onClick={(e) => onToggleFavorite(e, contact)}
        disabled={favLoading}
        aria-label={contact.favorite ? "Unmark favorite" : "Mark as favorite"}
        className="absolute right-4 top-4 rounded-lg p-1 text-ink-soft/40 transition hover:text-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
      >
        <Star
          className={cn(
            "h-4 w-4 transition",
            contact.favorite ? "fill-amber-400 text-amber-400" : ""
          )}
        />
      </button>

      {/* Dropdown — positioned below the star */}
      <div
        className="absolute right-3 top-10 mt-1"
        onClick={(e) => e.stopPropagation()}
      >
        <Dropdown
          trigger={
            <button className="rounded-lg p-1.5 text-ink-soft/50 transition hover:bg-surface-muted hover:text-ink-soft">
              <MoreHorizontal className="h-4 w-4" />
            </button>
          }
        >
          <DropdownItem onClick={onEdit}>
            <Pencil className="h-4 w-4" /> Edit
          </DropdownItem>
          {canDelete && (
            <DropdownItem danger onClick={onDelete}>
              <Trash2 className="h-4 w-4" /> Delete
            </DropdownItem>
          )}
        </Dropdown>
      </div>

      {/* Avatar + identity */}
      <div className="flex items-start gap-3 pr-8">
        <Avatar name={contact.name} size="md" />
        <div className="min-w-0">
          <p className="font-semibold text-ink leading-tight truncate">
            {contact.name}
          </p>
          {(contact.title || contact.company) && (
            <p className="mt-0.5 text-sm text-ink-soft truncate">
              {[contact.title, contact.company].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      </div>

      {/* Tags */}
      {contact.tags?.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {contact.tags.slice(0, 3).map((tag) => (
            <Badge
              key={tag}
              className="bg-brand-50 text-brand-700 text-[11px] px-2 py-0.5"
            >
              {tag}
            </Badge>
          ))}
          {contact.tags.length > 3 && (
            <Badge className="bg-surface-muted text-ink-soft text-[11px] px-2 py-0.5">
              +{contact.tags.length - 3}
            </Badge>
          )}
        </div>
      )}

      {/* Contact info rows */}
      <div className="mt-3 space-y-1.5">
        {contact.email && (
          <div className="flex items-center gap-2 text-sm text-ink-soft min-w-0">
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{contact.email}</span>
          </div>
        )}
        {contact.phone && (
          <div className="flex items-center gap-2 text-sm text-ink-soft">
            <Phone className="h-3.5 w-3.5 shrink-0" />
            <span>{contact.phone}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── ContactTableRow ────────────────────────────────────────────────────────
   Single row for the table view.
   ──────────────────────────────────────────────────────────────────────────── */
function ContactTableRow({
  contact,
  flipId,
  favLoading,
  canDelete,
  onToggleFavorite,
  onOpen,
  onEdit,
  onDelete,
}) {
  return (
    <tr
      data-flip-id={flipId}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          onOpen();
        }
      }}
      tabIndex={0}
      className="group cursor-pointer border-b border-line transition hover:bg-surface-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 last:border-0"
    >
      {/* Contact (avatar + name + company) */}
      <td className="px-6 py-3.5">
        <div className="flex items-center gap-3">
          <Avatar name={contact.name} size="sm" />
          <div>
            <p className="font-medium text-ink">{contact.name}</p>
            <p className="text-xs text-ink-soft">
              {contact.company || contact.email || "—"}
            </p>
          </div>
        </div>
      </td>

      {/* Title */}
      <td className="px-6 py-3.5 text-sm text-ink-soft">
        {contact.title || "—"}
      </td>

      {/* Tags */}
      <td className="px-6 py-3.5">
        <div className="flex flex-wrap gap-1">
          {(contact.tags || []).slice(0, 2).map((tag) => (
            <Badge
              key={tag}
              className="bg-brand-50 text-brand-700 text-[11px] px-2 py-0.5"
            >
              {tag}
            </Badge>
          ))}
          {(contact.tags || []).length > 2 && (
            <Badge className="bg-surface-muted text-ink-soft text-[11px] px-2 py-0.5">
              +{contact.tags.length - 2}
            </Badge>
          )}
          {!(contact.tags?.length) && (
            <span className="text-xs text-ink-soft/50">—</span>
          )}
        </div>
      </td>

      {/* Email */}
      <td className="px-6 py-3.5 text-sm text-ink-soft">
        {contact.email ? (
          <a
            href={`mailto:${contact.email}`}
            onClick={(e) => e.stopPropagation()}
            className="hover:text-brand-700 hover:underline transition"
          >
            {contact.email}
          </a>
        ) : (
          "—"
        )}
      </td>

      {/* Phone */}
      <td className="px-6 py-3.5 text-sm text-ink-soft">
        {contact.phone || "—"}
      </td>

      {/* Actions */}
      <td className="px-6 py-3.5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1">
          {/* Favorite star */}
          <button
            onClick={(e) => onToggleFavorite(e, contact)}
            disabled={favLoading}
            aria-label={contact.favorite ? "Unmark favorite" : "Mark as favorite"}
            className="rounded-lg p-1.5 text-ink-soft/40 transition hover:text-amber-400"
          >
            <Star
              className={cn(
                "h-4 w-4 transition",
                contact.favorite ? "fill-amber-400 text-amber-400" : ""
              )}
            />
          </button>
          <Dropdown
            trigger={
              <button className="rounded-lg p-1.5 text-ink-soft transition hover:bg-surface-muted">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            }
          >
            <DropdownItem onClick={onEdit}>
              <Pencil className="h-4 w-4" /> Edit
            </DropdownItem>
            {canDelete && (
              <DropdownItem danger onClick={onDelete}>
                <Trash2 className="h-4 w-4" /> Delete
              </DropdownItem>
            )}
          </Dropdown>
        </div>
      </td>
    </tr>
  );
}

/* ─── ContactFormDialog ──────────────────────────────────────────────────────
   Add / Edit dialog backed by react-hook-form.
   Tags are entered as a comma-separated string and split on submit.
   ──────────────────────────────────────────────────────────────────────────── */
function ContactFormDialog({ open, contact, onClose, onSaved }) {
  const isEdit = Boolean(contact);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm();

  // Reset form defaults when dialog opens or the editing target changes
  useEffect(() => {
    if (open) {
      reset(
        contact
          ? {
              name: contact.name || "",
              title: contact.title || "",
              company: contact.company || "",
              email: contact.email || "",
              phone: contact.phone || "",
              tags: (contact.tags || []).join(", "),
              notes: contact.notes || "",
              favorite: contact.favorite || false,
            }
          : {
              name: "",
              title: "",
              company: "",
              email: "",
              phone: "",
              tags: "",
              notes: "",
              favorite: false,
            }
      );
    }
  }, [open, contact, reset]);

  const onSubmit = async (values) => {
    // Parse comma-separated tags into a clean array
    const tags = values.tags
      ? values.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const payload = { ...values, tags };

    try {
      if (isEdit) {
        await contactsApi.update(contact._id, payload);
        toast.success("Contact updated");
      } else {
        await contactsApi.create(payload);
        toast.success("Contact added");
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err?.message || "Something went wrong");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit contact" : "New contact"}
      description={
        isEdit
          ? "Update the details below."
          : "Fill in the details to add a new contact."
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 mt-2">
        {/* Name (required) */}
        <Field label="Full name" error={errors.name?.message}>
          <Input
            {...register("name", { required: "Name is required" })}
            placeholder="Jane Doe"
            autoFocus
          />
        </Field>

        {/* Title + Company in a two-column row */}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Title">
            <Input {...register("title")} placeholder="Head of Design" />
          </Field>
          <Field label="Company">
            <Input {...register("company")} placeholder="Acme Inc." />
          </Field>
        </div>

        {/* Email + Phone */}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Email">
            <Input
              {...register("email")}
              type="email"
              placeholder="jane@acme.com"
            />
          </Field>
          <Field label="Phone">
            <Input
              {...register("phone")}
              type="tel"
              placeholder="+1 555 000 0000"
            />
          </Field>
        </div>

        {/* Tags — comma-separated */}
        <Field label="Tags" error={errors.tags?.message}>
          <div className="relative">
            <Tag className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
            <Input
              {...register("tags")}
              placeholder="e.g. client, vip, partner"
              className="pl-10"
            />
          </div>
          <p className="mt-1 text-xs text-ink-soft">
            Separate multiple tags with commas.
          </p>
        </Field>

        {/* Notes */}
        <Field label="Notes">
          <Textarea
            {...register("notes")}
            placeholder="Any relevant context, history, or reminders…"
            rows={3}
          />
        </Field>

        {/* Favorite toggle */}
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 transition hover:bg-surface-muted select-none">
          <input
            type="checkbox"
            {...register("favorite")}
            className="h-4 w-4 rounded accent-brand-600"
          />
          <div>
            <p className="text-sm font-medium text-ink">Mark as favorite</p>
            <p className="text-xs text-ink-soft">
              Starred contacts appear highlighted in your grid.
            </p>
          </div>
          <Star className="ml-auto h-4 w-4 text-amber-400" />
        </label>

        {/* Form actions */}
        <div className="flex gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" className="flex-1" loading={isSubmitting}>
            {isEdit ? "Save changes" : "Add contact"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
