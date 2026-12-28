import { Badge } from "../ui";

const STATUS_TONES = {
  Draft: "bg-slate-100 text-slate-700",
  "Pending Review": "bg-amber-50 text-amber-700",
  Approved: "bg-sky-50 text-sky-700",
  Published: "bg-emerald-50 text-emerald-700",
  Rejected: "bg-rose-50 text-rose-700",
  Scheduled: "bg-violet-50 text-violet-700",
  Archived: "bg-slate-200 text-slate-700",
};

export function BlogStatusBadge({ status }) {
  return (
    <Badge className={STATUS_TONES[status] || "bg-slate-100 text-slate-700"}>
      {status}
    </Badge>
  );
}
