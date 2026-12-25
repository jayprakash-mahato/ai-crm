import { Card } from "../ui";
import { cn } from "../../lib/utils";

export function DashboardKpiCard({ icon: Icon, label, value, hint, tint }) {
  return (
    <Card className="group flex min-w-0 items-start gap-4 p-5 transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-[var(--shadow-pop)]">
      <div
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition duration-200 group-hover:scale-105",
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
