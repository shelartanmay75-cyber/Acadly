import { Layers } from "lucide-react";
import type { DashboardOverviewMeta } from "../../types/dashboard";

interface AcademicOverviewSectionProps {
  overview: DashboardOverviewMeta | null;
  isLoading?: boolean;
}

function formatLastUpdated(iso: string | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    day: "numeric",
  }).format(date);
}

/**
 * Compact, chart-free academic overview strip displaying live scope metadata.
 */
export function AcademicOverviewSection({
  overview,
  isLoading = false,
}: AcademicOverviewSectionProps) {
  const items = [
    {
      label: "Authorised Scope",
      value: overview?.scopeLabel ?? "—",
    },
    {
      label: "Active Divisions",
      value: overview ? String(overview.activeDivisions) : "—",
    },
    {
      label: "Last Synced",
      value: formatLastUpdated(overview?.lastUpdatedAt),
    },
  ];

  return (
    <section
      className="md-card rounded-xl px-5 py-4"
      aria-labelledby="academic-overview-heading"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2.5">
          <Layers
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--md-text-secondary)" }}
            strokeWidth={1.8}
          />
          <h2
            id="academic-overview-heading"
            className="text-sm font-semibold tracking-tight"
            style={{ color: "var(--md-text-primary)" }}
          >
            Academic Overview
          </h2>
        </div>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-6">
          {items.map((item) => (
            <div key={item.label} className="space-y-0.5">
              <dt
                className="text-[11px] font-medium uppercase tracking-wider"
                style={{ color: "var(--md-text-muted)" }}
              >
                {item.label}
              </dt>
              {isLoading ? (
                <dd>
                  <div className="md-skeleton mt-1 h-3.5 w-24 rounded" />
                </dd>
              ) : (
                <dd
                  className="md-tabular text-xs font-medium"
                  style={{ color: "var(--md-text-secondary)" }}
                >
                  {item.value}
                </dd>
              )}
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
