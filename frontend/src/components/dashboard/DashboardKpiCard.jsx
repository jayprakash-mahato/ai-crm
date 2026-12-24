import { Card } from "../ui";
import { cn } from "../../lib/utils";

export function DashboardKpiCard({ icon: Icon, label, value, hint, tint }) {
  return (
    <Card className="flex min-w-0 items-start gap-4 p-5">
      <div
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
          tint,
        )}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm text-ink-soft">{label}</p>
        <p className="mt-1 truncate font-display text-2xl font-bold text-ink">
          {value}
        </p>
        {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
      </div>
    </Card>
  );
}
