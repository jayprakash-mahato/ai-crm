import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Building2,
  CalendarDays,
  Check,
  Mail,
  Pencil,
  Phone,
  Pin,
  Sparkles,
  Trash2,
  UserRound,
  Wand2,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Drawer,
  Field,
  Input,
  Select,
  Spinner,
  Textarea,
} from "../ui";
import { AiEmailDialog } from "../ai/AiEmailDialog";
import {
  aiApi,
  contactsApi,
  leadsApi,
  notesApi,
  tasksApi,
} from "../../lib/services";
import { currency, shortDate } from "../../lib/format";
import {
  LEAD_PRIORITIES,
  LEAD_SOURCES,
  LEAD_STAGES,
  PRIORITY_STYLES,
  STAGE_STYLES,
} from "../../lib/constants";
import { cn } from "../../lib/utils";

const getLeadValues = (lead) => ({
  name: lead?.name || "",
  email: lead?.email || "",
  phone: lead?.phone || "",
  company: lead?.company || "",
  jobTitle: lead?.jobTitle || lead?.title || "",
  stage: lead?.stage || lead?.status || "New",
  priority: lead?.priority || "Medium",
  source: lead?.source || "Website",
  estimatedValue: lead?.estimatedValue ?? lead?.value ?? 0,
  description: lead?.description || lead?.notes || "",
});

const relatedLeadId = (record) => {
  const link = record?.lead || record?.relatedLead;
  return typeof link === "object" ? link?._id : link;
};

/** Reusable slide-over for lead details, related records, editing and AI actions. */
export function LeadDrawer({
  open,
  onClose,
  lead,
  onUpdated,
  onDelete,
  canDelete,
}) {
  if (!lead) return null;
  return (
    <LeadDrawerContent
      key={lead._id}
      open={open}
      onClose={onClose}
      lead={lead}
      onUpdated={onUpdated}
      onDelete={onDelete}
      canDelete={canDelete}
    />
  );
}

function LeadDrawerContent({
  open,
  onClose,
  lead,
  onUpdated,
  onDelete,
  canDelete,
}) {
  const leadId = lead._id;
  const company = lead.company;
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [emailOpen, setEmailOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => getLeadValues(lead));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [related, setRelated] = useState({ contacts: [], notes: [], tasks: [] });
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [relatedError, setRelatedError] = useState("");
  const relatedRequestId = useRef(0);

  const loadRelated = useCallback(async () => {
    if (!leadId) return;
    const requestId = ++relatedRequestId.current;
    setRelatedLoading(true);
    setRelatedError("");
    try {
      const [contactResult, noteResult, taskResult] = await Promise.all([
        contactsApi.listAll(),
        notesApi.list(),
        tasksApi.list(),
      ]);
      if (requestId !== relatedRequestId.current) return;
      const companyName = company?.trim().toLowerCase();
      const isLeadRelated = (record) => {
        const linkedLead = record?.lead || record?.relatedLead;
        const linkedCompany =
          typeof linkedLead === "object" ? linkedLead?.company : "";
        return (
          relatedLeadId(record) === leadId ||
          (companyName && linkedCompany?.trim().toLowerCase() === companyName)
        );
      };
      setRelated({
        contacts: (contactResult.contacts || []).filter(
          (contact) =>
            relatedLeadId(contact) === leadId ||
            (companyName && contact.company?.trim().toLowerCase() === companyName),
        ),
        notes: (noteResult.notes || []).filter(isLeadRelated),
        tasks: (taskResult.tasks || []).filter(isLeadRelated),
      });
    } catch (error) {
      if (requestId === relatedRequestId.current) {
        setRelatedError(error.message || "Could not load related records");
      }
    } finally {
      if (requestId === relatedRequestId.current) setRelatedLoading(false);
    }
  }, [leadId, company]);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadRelated();
      return undefined;
    });
    return () => {
      active = false;
      relatedRequestId.current += 1;
    };
  }, [open, loadRelated]);

  const stage = STAGE_STYLES[lead.stage || lead.status] || STAGE_STYLES.New;
  const stageName = lead.stage || lead.status || "New";
  const priority = lead.priority || "Medium";
  const assignedTo =
    typeof lead.assignedTo === "object"
      ? lead.assignedTo?.name || lead.assignedTo?.email
      : lead.assignedTo;

  const runSummary = async () => {
    setSummaryLoading(true);
    setSummaryError("");
    try {
      setSummary(await aiApi.leadSummary({ leadId: lead._id }));
    } catch (error) {
      setSummaryError(error.message || "Could not summarize this lead");
    } finally {
      setSummaryLoading(false);
    }
  };

  const saveLead = async (event) => {
    event.preventDefault();
    setSaveError("");
    if (!draft.name.trim()) {
      setSaveError("Name is required.");
      return;
    }
    setSaving(true);
    try {
      const response = await leadsApi.update(lead._id, {
        ...draft,
        name: draft.name.trim(),
        estimatedValue: Number(draft.estimatedValue) || 0,
      });
      onUpdated?.(response.lead);
      setEditing(false);
    } catch (error) {
      setSaveError(error.message || "Could not update this lead");
    } finally {
      setSaving(false);
    }
  };

  const updateDraft = (key, value) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const closeDrawer = () => {
    setEditing(false);
    setSummary(null);
    setSummaryError("");
    setSaveError("");
    onClose();
  };

  const riskTone =
    summary?.riskScore >= 66
      ? "text-rose-600"
      : summary?.riskScore >= 33
        ? "text-amber-600"
        : "text-brand-700";

  return (
    <>
      <Drawer open={open} onClose={closeDrawer} title="Lead details">
        <div className="flex items-center gap-4">
          <Avatar name={lead.name} size="lg" />
          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold text-ink">{lead.name}</h2>
            <p className="truncate text-sm text-ink-soft">{lead.company || "—"}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Badge className={stage.badge} dot={stage.dot}>{stageName}</Badge>
          <Badge className={PRIORITY_STYLES[priority]}>{priority} priority</Badge>
          {lead.source && <Badge>{lead.source}</Badge>}
          {(lead.tags || []).map((tag) => <Badge key={tag}>{tag}</Badge>)}
        </div>

        {editing ? (
          <form onSubmit={saveLead} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name" className="col-span-2">
                <Input
                  autoFocus
                  value={draft.name}
                  onChange={(event) => updateDraft("name", event.target.value)}
                  required
                />
              </Field>
              <Field label="Company">
                <Input value={draft.company} onChange={(event) => updateDraft("company", event.target.value)} />
              </Field>
              <Field label="Job title">
                <Input value={draft.jobTitle} onChange={(event) => updateDraft("jobTitle", event.target.value)} />
              </Field>
              <Field label="Email">
                <Input type="email" value={draft.email} onChange={(event) => updateDraft("email", event.target.value)} />
              </Field>
              <Field label="Phone">
                <Input value={draft.phone} onChange={(event) => updateDraft("phone", event.target.value)} />
              </Field>
              <Field label="Stage">
                <Select value={draft.stage} onChange={(event) => updateDraft("stage", event.target.value)}>
                  {LEAD_STAGES.map((item) => <option key={item}>{item}</option>)}
                </Select>
              </Field>
              <Field label="Priority">
                <Select value={draft.priority} onChange={(event) => updateDraft("priority", event.target.value)}>
                  {LEAD_PRIORITIES.map((item) => <option key={item}>{item}</option>)}
                </Select>
              </Field>
              <Field label="Source" className="col-span-2">
                <Select value={draft.source} onChange={(event) => updateDraft("source", event.target.value)}>
                  {LEAD_SOURCES.map((item) => <option key={item}>{item}</option>)}
                </Select>
              </Field>
              <Field label="Deal value (USD)" className="col-span-2">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.estimatedValue}
                  onChange={(event) => updateDraft("estimatedValue", event.target.value)}
                />
              </Field>
              <Field label="Description" className="col-span-2">
                <Textarea value={draft.description} onChange={(event) => updateDraft("description", event.target.value)} />
              </Field>
            </div>
            {saveError && <InlineError>{saveError}</InlineError>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => { setEditing(false); setDraft(getLeadValues(lead)); }}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                <Check className="h-4 w-4" /> Save changes
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="mt-5 rounded-2xl bg-surface p-4 shadow-[var(--shadow-soft)]">
              <p className="text-xs uppercase tracking-wide text-ink-soft">Deal value</p>
              <p className="mt-1 text-2xl font-bold text-ink">
                {currency(lead.estimatedValue ?? lead.value)}
              </p>
            </div>

            <section className="mt-5" aria-label="Lead information">
              <div className="grid grid-cols-2 gap-3">
                <DetailItem icon={Mail} label="Email" value={lead.email} href={lead.email ? `mailto:${lead.email}` : undefined} />
                <DetailItem icon={Phone} label="Phone" value={lead.phone} href={lead.phone ? `tel:${lead.phone}` : undefined} />
                <DetailItem icon={Building2} label="Company" value={lead.company} />
                <DetailItem icon={UserRound} label="Job title" value={lead.jobTitle || lead.title} />
                <DetailItem label="Source" value={lead.source} />
                <DetailItem label="Assigned to" value={assignedTo} />
              </div>
              {(lead.description || lead.notes) && (
                <div className="mt-3 rounded-2xl bg-surface p-4 shadow-[var(--shadow-soft)]">
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">Description</p>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                    {lead.description || lead.notes}
                  </p>
                </div>
              )}
            </section>
          </>
        )}

        <section className="mt-6 border-t border-line pt-5" aria-label="Related records">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Related records</h3>
            {!relatedLoading && (
              <Button type="button" size="sm" variant="subtle" onClick={() => void loadRelated()}>
                Refresh
              </Button>
            )}
          </div>
          {relatedLoading ? (
            <div className="flex items-center gap-2 py-4 text-sm text-ink-soft">
              <Spinner className="p-0" /> Loading related records…
            </div>
          ) : relatedError ? (
            <div className="space-y-2">
              <InlineError>{relatedError}</InlineError>
              <Button type="button" size="sm" variant="outline" onClick={() => void loadRelated()}>
                Try again
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <RelatedSection title="Contacts" count={related.contacts.length} icon={UserRound}>
                {related.contacts.map((contact) => (
                  <RelatedRow key={contact._id} title={contact.name} detail={contact.title || contact.email} />
                ))}
              </RelatedSection>
              <RelatedSection title="Notes" count={related.notes.length} icon={Pin}>
                {related.notes.map((note) => (
                  <RelatedRow key={note._id} title={note.content} detail={shortDate(note.createdAt)} pinned={note.pinned} />
                ))}
              </RelatedSection>
              <RelatedSection title="Tasks" count={related.tasks.length} icon={CalendarDays}>
                {related.tasks.map((task) => (
                  <RelatedRow
                    key={task._id}
                    title={task.title}
                    detail={`${task.status || "Pending"}${task.dueDate ? ` · Due ${shortDate(task.dueDate)}` : ""}`}
                  />
                ))}
              </RelatedSection>
            </div>
          )}
        </section>

        <section className="mt-6 rounded-2xl border border-brand-100 bg-brand-50/60 p-4" aria-label="AI lead summary">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-brand-800">
              <Sparkles className="h-4 w-4" /> AI Lead Summary
            </div>
            <Button type="button" size="sm" variant="subtle" onClick={runSummary} loading={summaryLoading}>
              {summary ? "Refresh" : "Analyze"}
            </Button>
          </div>
          {summaryLoading && <Spinner className="p-4" />}
          {summaryError && <div className="mt-3"><InlineError>{summaryError}</InlineError></div>}
          {summary && !summaryLoading && (
            <div className="mt-3 space-y-3 animate-fade-up">
              <p className="text-sm leading-relaxed text-ink">{summary.summary}</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-surface p-3 text-center">
                  <p className="text-xs text-ink-soft">Risk score</p>
                  <p className={cn("text-lg font-bold", riskTone)}>{summary.riskScore}<span className="text-sm text-ink-soft">/100</span></p>
                </div>
                <div className="rounded-xl bg-surface p-3 text-center">
                  <p className="text-xs text-ink-soft">Suggested priority</p>
                  <p className="text-lg font-bold text-ink">{summary.suggestedPriority}</p>
                </div>
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-surface p-3">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <p className="text-sm text-ink"><span className="font-medium">Next best action: </span>{summary.nextBestAction}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <SummaryEvidenceList
                  title="Risk factors"
                  items={summary.riskFactors}
                  icon={AlertCircle}
                  emptyMessage="No specific risks identified from the available records."
                  className="text-rose-700"
                />
                <SummaryEvidenceList
                  title="Positive signals"
                  items={summary.positiveSignals}
                  icon={Check}
                  emptyMessage="No positive signals identified from the available records."
                  className="text-emerald-700"
                />
              </div>
            </div>
          )}
        </section>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" onClick={() => setEmailOpen(true)} className="col-span-2">
            <Wand2 className="h-4 w-4" /> Generate AI email
          </Button>
          {!editing && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => { setDraft(getLeadValues(lead)); setSaveError(""); setEditing(true); }}
            >
              <Pencil className="h-4 w-4" /> Edit
            </Button>
          )}
          {canDelete && (
            <Button type="button" variant="danger" onClick={() => onDelete(lead)}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          )}
        </div>

        <div className="mt-4 flex justify-center gap-4 text-xs text-ink-soft">
          <span>Added {shortDate(lead.createdAt)}</span>
          {lead.updatedAt && <span>Updated {shortDate(lead.updatedAt)}</span>}
        </div>
      </Drawer>

      <AiEmailDialog open={emailOpen} onClose={() => setEmailOpen(false)} lead={lead} />
    </>
  );
}

function DetailItem({ icon: Icon, label, value, href }) {
  if (!value) return null;
  const content = (
    <div className="flex min-w-0 items-start gap-2 rounded-xl bg-surface p-3">
      {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft" />}
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-ink-soft">{label}</p>
        <p className="truncate text-sm text-ink">{value}</p>
      </div>
    </div>
  );
  return href ? <a href={href} className="block">{content}</a> : content;
}

function RelatedSection({ title, count, icon: Icon, children }) {
  return (
    <div>
      <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
        <Icon className="h-3.5 w-3.5" /> {title} <span>({count})</span>
      </h4>
      {count ? (
        <div className="space-y-2">{children}</div>
      ) : (
        <p className="rounded-xl bg-surface px-3 py-2 text-sm text-ink-soft">No related {title.toLowerCase()}.</p>
      )}
    </div>
  );
}

function RelatedRow({ title, detail, pinned }) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2">
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 text-sm leading-relaxed text-ink">{title}</p>
        {pinned && <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />}
      </div>
      {detail && <p className="mt-1 text-xs text-ink-soft">{detail}</p>}
    </div>
  );
}

function SummaryEvidenceList({
  title,
  items = [],
  icon: Icon,
  emptyMessage,
  className,
}) {
  return (
    <div className="rounded-xl bg-surface p-3">
      <h4 className={cn("text-xs font-semibold", className)}>{title}</h4>
      {items.length > 0 ? (
        <ul className="mt-2 space-y-1.5">
          {items.map((item, index) => (
            <li key={`${title}-${index}`} className="flex items-start gap-1.5 text-xs leading-relaxed text-ink">
              <Icon className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", className)} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs leading-relaxed text-ink-soft">{emptyMessage}</p>
      )}
    </div>
  );
}

function InlineError({ children }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {children}
    </p>
  );
}
