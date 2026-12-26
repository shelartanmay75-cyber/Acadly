import { Layers } from "lucide-react";

interface OverviewItem {
  label: string;
  value: string;
}

const OVERVIEW_ITEMS: readonly OverviewItem[] = [
  {
    label: "Authorised Scope",
    value: "Loaded from backend in data phase",
  },
  {
    label: "Active Term",
    value: "Placeholder — configure academic year",
  },
  {
    label: "Metrics Source",
    value: "Awaiting live API connection",
  },
];

/**
 * Compact, chart-free academic overview strip keeping the initial layout
 * balanced and uncluttered.
 */
export function AcademicOverviewSection() {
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
          {OVERVIEW_ITEMS.map((item) => (
            <div key={item.label} className="space-y-0.5">
              <dt
                className="text-[11px] font-medium uppercase tracking-wider"
                style={{ color: "var(--md-text-muted)" }}
              >
                {item.label}
              </dt>
              <dd
                className="text-xs font-medium"
                style={{ color: "var(--md-text-secondary)" }}
              >
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
