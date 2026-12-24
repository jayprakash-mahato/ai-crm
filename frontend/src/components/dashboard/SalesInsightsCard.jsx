import { useEffect, useState } from "react";
import {
  AlertCircle,
  Lightbulb,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { aiApi } from "../../lib/services";
import { Button, Card, Skeleton } from "../ui";
import { cn } from "../../lib/utils";

const IMPACT_STYLES = {
  low: "bg-sky-50 text-sky-700",
  medium: "bg-amber-50 text-amber-700",
  high: "bg-rose-50 text-rose-700",
};

function InsightsSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading sales insights">
      <Skeleton className="h-24 rounded-2xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
    </div>
  );
}

export function SalesInsightsCard({ workspaceId }) {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    if (!workspaceId) return undefined;

    void aiApi
      .salesInsights(workspaceId)
      .then((response) => {
        if (active) {
          setInsights(response.insights);
          setError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || "Could not load sales insights");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [workspaceId, retry]);
  const displayedError = workspaceId
    ? error
    : "Workspace information is unavailable.";

  return (
    <Card className="space-y-5 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <Sparkles className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-semibold text-ink">AI Sales Insights</h2>
          <p className="mt-1 text-xs text-ink-soft">
            Recommendations based on aggregated workspace CRM metrics.
          </p>
        </div>
      </div>

      {workspaceId && loading ? (
        <InsightsSkeleton />
      ) : displayedError ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {displayedError}
          </span>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setLoading(true);
              setRetry((current) => current + 1);
            }}
          >
            <RefreshCw className="h-4 w-4" /> Retry
          </Button>
        </div>
      ) : insights ? (
        <>
          <div className="flex flex-col gap-4 rounded-2xl bg-surface-muted/50 p-4 sm:flex-row sm:items-center">
            <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-4 border-brand-100 bg-surface">
              <span className="text-2xl font-bold text-brand-700">
                {insights.healthScore}
              </span>
              <span className="text-[11px] text-ink-soft">out of 100</span>
            </div>
            <div>
              <p className="flex items-center gap-2 font-semibold text-ink">
                <TrendingUp className="h-4 w-4 text-brand-700" />
                Workspace health score
              </p>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                A directional assessment based on current pipeline, conversions,
                overdue tasks, sources, and recent activity.
              </p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section aria-label="Sales observations">
              <h3 className="mb-3 text-sm font-semibold text-ink">
                Observations
              </h3>
              {insights.observations.length ? (
                <ul className="space-y-3">
                  {insights.observations.map((observation, index) => (
                    <li
                      key={`${observation.title}-${index}`}
                      className="rounded-xl border border-line p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-medium text-ink">
                          {observation.title}
                        </h4>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-medium capitalize",
                            IMPACT_STYLES[observation.impact],
                          )}
                        >
                          {observation.impact} impact
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                        {observation.description}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-surface-muted/50 p-3 text-sm text-ink-soft">
                  There are not enough CRM metrics for specific observations.
                </p>
              )}
            </section>

            <section aria-label="Recommended actions">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
                <Lightbulb className="h-4 w-4 text-amber-600" />
                Recommended actions
              </h3>
              {insights.recommendations.length ? (
                <ul className="space-y-3">
                  {insights.recommendations.map((recommendation, index) => (
                    <li
                      key={`${recommendation.title}-${index}`}
                      className="rounded-xl border border-line p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-medium text-ink">
                          {recommendation.title}
                        </h4>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-medium capitalize",
                            IMPACT_STYLES[recommendation.priority],
                          )}
                        >
                          {recommendation.priority} priority
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                        {recommendation.description}
                      </p>
                      <p className="mt-2 text-sm font-medium text-brand-800">
                        Action: {recommendation.action}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-surface-muted/50 p-3 text-sm text-ink-soft">
                  No recommendations are available from the current metrics.
                </p>
              )}
            </section>
          </div>
        </>
      ) : (
        <p className="text-sm text-ink-soft">
          No AI insights were returned. Retry to analyze the current metrics.
        </p>
      )}
    </Card>
  );
}
