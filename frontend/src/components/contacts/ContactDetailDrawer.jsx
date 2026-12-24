import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Building2,
  Mail,
  Pencil,
  Phone,
  Star,
  Tag,
  Trash2,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Drawer,
  Spinner,
} from "../ui";
import { leadsApi } from "../../lib/services";
import { currency, relative, shortDate } from "../../lib/format";
import { STAGE_STYLES } from "../../lib/constants";

export function ContactDetailDrawer({
  open,
  contact,
  onClose,
  onEdit,
  onDelete,
  canDelete,
}) {
  if (!contact) return null;
  return (
    <ContactDetailDrawerContent
      key={contact._id}
      open={open}
      contact={contact}
      onClose={onClose}
      onEdit={onEdit}
      onDelete={onDelete}
      canDelete={canDelete}
    />
  );
}

function ContactDetailDrawerContent({
  open,
  contact,
  onClose,
  onEdit,
  onDelete,
  canDelete,
}) {
  const contactId = contact._id;
  const [leads, setLeads] = useState([]);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [leadsError, setLeadsError] = useState("");
  const requestId = useRef(0);

  const loadLeads = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    setLoadingLeads(true);
    setLeadsError("");
    try {
      const response = await leadsApi.listAll({
        contactId,
        sortBy: "order",
        sortOrder: "asc",
      });
      if (currentRequestId === requestId.current) setLeads(response.leads);
    } catch (error) {
      if (currentRequestId === requestId.current) {
        setLeadsError(error.message || "Could not load associated leads");
      }
    } finally {
      if (currentRequestId === requestId.current) setLoadingLeads(false);
    }
  }, [contactId]);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadLeads();
      return undefined;
    });
    return () => {
      active = false;
      requestId.current += 1;
    };
  }, [open, loadLeads]);

  return (
    <Drawer open={open} onClose={onClose} title="Contact details">
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Avatar name={contact.name} size="lg" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-xl font-semibold text-ink">
                {contact.name}
              </h2>
              {contact.favorite && (
                <Star className="h-4 w-4 shrink-0 fill-amber-400 text-amber-400" />
              )}
            </div>
            {(contact.title || contact.company) && (
              <p className="mt-0.5 truncate text-sm text-ink-soft">
                {[contact.title, contact.company].filter(Boolean).join(" · ")}
              </p>
            )}
            {contact.favorite && (
              <Badge className="mt-1.5 bg-amber-50 text-amber-700 text-[11px]">
                Favorite
              </Badge>
            )}
          </div>
        </div>

        <div className="divide-y divide-line rounded-2xl border border-line">
          {contact.email && (
            <DetailRow icon={Mail} label="Email">
              <a
                href={`mailto:${contact.email}`}
                className="break-all text-brand-700 hover:underline"
              >
                {contact.email}
              </a>
            </DetailRow>
          )}
          {contact.phone && (
            <DetailRow icon={Phone} label="Phone">
              <a
                href={`tel:${contact.phone}`}
                className="text-brand-700 hover:underline"
              >
                {contact.phone}
              </a>
            </DetailRow>
          )}
          {contact.company && (
            <DetailRow icon={Building2} label="Company">
              {contact.company}
            </DetailRow>
          )}
        </div>

        {contact.tags?.length > 0 && (
          <section aria-label="Contact tags">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-soft">
              <Tag className="h-3.5 w-3.5" /> Tags
            </div>
            <div className="flex flex-wrap gap-1.5">
              {contact.tags.map((tag) => (
                <Badge key={tag} className="bg-brand-50 text-brand-700">
                  {tag}
                </Badge>
              ))}
            </div>
          </section>
        )}

        {contact.notes && (
          <section aria-label="Contact notes">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-soft">
              Notes
            </p>
            <p className="whitespace-pre-line rounded-xl bg-surface-muted px-4 py-3 text-sm leading-relaxed text-ink">
              {contact.notes}
            </p>
          </section>
        )}

        <section aria-label="Associated leads">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">
              Associated leads <span className="text-ink-soft">({leads.length})</span>
            </h3>
            {!loadingLeads && (
              <Button
                type="button"
                size="sm"
                variant="subtle"
                onClick={() => void loadLeads()}
              >
                Refresh
              </Button>
            )}
          </div>
          {loadingLeads ? (
            <Spinner className="p-5" />
          ) : leadsError ? (
            <div className="space-y-2">
              <p role="alert" className="flex gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" /> {leadsError}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void loadLeads()}
              >
                Try again
              </Button>
            </div>
          ) : leads.length ? (
            <div className="space-y-2">
              {leads.map((lead) => {
                const stageName = lead.stage || lead.status || "New";
                const stage = STAGE_STYLES[stageName] || STAGE_STYLES.New;
                return (
                  <article
                    key={lead._id}
                    className="rounded-xl border border-line bg-surface p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {lead.name}
                        </p>
                        {lead.company && (
                          <p className="truncate text-xs text-ink-soft">
                            {lead.company}
                          </p>
                        )}
                      </div>
                      <Badge className={stage.badge} dot={stage.dot}>
                        {stageName}
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-ink">
                      {currency(lead.estimatedValue ?? lead.value)}
                    </p>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl bg-surface-muted px-3 py-3 text-sm text-ink-soft">
              No leads are linked to this contact yet.
            </p>
          )}
        </section>

        <p className="text-xs text-ink-soft">
          Added {shortDate(contact.createdAt)}{" "}
          <span className="opacity-60">({relative(contact.createdAt)})</span>
        </p>

        <div className="flex gap-3 border-t border-line pt-4">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onEdit}
          >
            <Pencil className="h-4 w-4" /> Edit
          </Button>
          {canDelete && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              aria-label="Delete contact"
              onClick={onDelete}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </Drawer>
  );
}

function DetailRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Icon className="h-4 w-4 shrink-0 text-ink-soft" />
      <span className="w-16 shrink-0 text-xs text-ink-soft">{label}</span>
      <span className="min-w-0 break-words text-sm text-ink">{children}</span>
    </div>
  );
}
