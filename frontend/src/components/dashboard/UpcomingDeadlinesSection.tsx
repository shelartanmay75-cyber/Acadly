import { AlertTriangle, CalendarClock } from "lucide-react";
import type {
  DashboardDeadlineItem,
  DeadlineUrgency,
} from "../../types/dashboard";

interface UpcomingDeadlinesSectionProps {
  upcoming: readonly DashboardDeadlineItem[];
  overdue: readonly DashboardDeadlineItem[];
  isLoading?: boolean;
  error?: string | null;
}

function getStatusBadgeStyle(status: DeadlineUrgency) {
  if (status === "Overdue" || status === "Due Soon") {
    return {
      backgroundColor: "var(--md-rose-soft)",
      borderColor: "var(--md-rose-border)",
      color: "var(--md-rose)",
    };
  }
  return {
    backgroundColor: "var(--md-blue-soft)",
    borderColor: "var(--md-blue-border)",
    color: "var(--md-blue)",
  };
}

function formatDueDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatDivisions(divisions: readonly { id: string; name: string }[]): string {
  if (divisions.length === 0) return "—";
  if (divisions.length === 1) return divisions[0].name;
  return `${divisions[0].name} +${divisions.length - 1}`;
}

function DeadlineTable({ items }: { items: readonly DashboardDeadlineItem[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[540px] border-collapse text-left">
        <thead>
          <tr
            className="border-b text-[11px] font-medium uppercase tracking-wider"
            style={{
              borderColor: "var(--md-border)",
              color: "var(--md-text-muted)",
              backgroundColor: "var(--md-surface-subtle)",
            }}
          >
            <th className="px-5 py-2.5 font-medium">Assignment</th>
            <th className="px-3.5 py-2.5 font-medium">Subject</th>
            <th className="px-3.5 py-2.5 font-medium">Division</th>
            <th className="px-3.5 py-2.5 font-medium">Due Date</th>
            <th className="px-3.5 py-2.5 text-right font-medium">Pending</th>
            <th className="px-5 py-2.5 text-right font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => (
            <tr
              key={item.id}
              className="md-row"
              style={
                idx < items.length - 1
                  ? { borderBottom: "1px solid var(--md-border)" }
                  : undefined
              }
            >
              <td
                className="px-5 py-3.5 text-sm font-medium"
                style={{ color: "var(--md-text-primary)" }}
              >
                {item.title}
              </td>
              <td
                className="px-3.5 py-3.5 text-xs sm:text-sm"
                style={{ color: "var(--md-text-secondary)" }}
                title={item.subject.name}
              >
                {item.subject.code || item.subject.name}
              </td>
              <td
                className="px-3.5 py-3.5 text-xs sm:text-sm"
                style={{ color: "var(--md-text-secondary)" }}
                title={item.divisions.map((d) => d.name).join(", ")}
              >
                {formatDivisions(item.divisions)}
              </td>
              <td
                className="md-tabular whitespace-nowrap px-3.5 py-3.5 text-xs sm:text-sm"
                style={{ color: "var(--md-text-secondary)" }}
              >
                {formatDueDate(item.dueDate)}
              </td>
              <td
                className="md-tabular px-3.5 py-3.5 text-right text-xs font-medium sm:text-sm"
                style={{
                  color:
                    item.pendingCompletions > 0
                      ? "var(--md-text-primary)"
                      : "var(--md-text-muted)",
                }}
              >
                {item.pendingCompletions}
              </td>
              <td className="px-5 py-3.5 text-right">
                <span
                  className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap"
                  style={getStatusBadgeStyle(item.status)}
                >
                  {item.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function UpcomingDeadlinesSection({
  upcoming,
  overdue,
  isLoading = false,
  error = null,
}: UpcomingDeadlinesSectionProps) {
  const hasAny = upcoming.length > 0 || overdue.length > 0;

  return (
    <section
      className="md-card overflow-hidden rounded-xl"
      aria-labelledby="upcoming-deadlines-heading"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"
        style={{ borderColor: "var(--md-border)" }}
      >
        <div className="flex items-center gap-2.5">
          <CalendarClock
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--md-blue)" }}
            strokeWidth={1.8}
          />
          <h2
            id="upcoming-deadlines-heading"
            className="text-sm font-semibold tracking-tight"
            style={{ color: "var(--md-text-primary)" }}
          >
            Upcoming Academic Deadlines
          </h2>
        </div>

        {!isLoading && !error && overdue.length > 0 && (
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
            style={{
              backgroundColor: "var(--md-rose-soft)",
              borderColor: "var(--md-rose-border)",
              color: "var(--md-rose)",
            }}
          >
            <AlertTriangle className="h-3 w-3" />
            {overdue.length} overdue
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="divide-y" style={{ borderColor: "var(--md-border)" }}>
          {[0, 1, 2].map((key) => (
            <div
              key={key}
              className="flex items-center justify-between gap-4 px-5 py-4"
            >
              <div className="space-y-2">
                <div className="md-skeleton h-4 w-48 rounded" />
                <div className="md-skeleton h-3 w-32 rounded" />
              </div>
              <div className="md-skeleton h-6 w-20 rounded-full" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="px-5 py-10 text-center">
          <p className="text-sm" style={{ color: "var(--md-text-secondary)" }}>
            Unable to load academic deadlines.
          </p>
        </div>
      ) : !hasAny ? (
        <div className="px-5 py-10 text-center">
          <p className="text-sm" style={{ color: "var(--md-text-secondary)" }}>
            No published assignment deadlines found within your scope.
          </p>
        </div>
      ) : (
        <div>
          {overdue.length > 0 && (
            <div>
              <div
                className="flex items-center justify-between border-b px-5 py-2 text-[11px] font-medium uppercase tracking-wider"
                style={{
                  borderColor: "var(--md-border)",
                  backgroundColor: "var(--md-rose-soft)",
                  color: "var(--md-rose)",
                }}
              >
                <span>Overdue</span>
                <span className="md-tabular">{overdue.length}</span>
              </div>
              <DeadlineTable items={overdue} />
            </div>
          )}

          {upcoming.length > 0 && (
            <div
              style={
                overdue.length > 0
                  ? { borderTop: "1px solid var(--md-border)" }
                  : undefined
              }
            >
              {overdue.length > 0 && (
                <div
                  className="flex items-center justify-between border-b px-5 py-2 text-[11px] font-medium uppercase tracking-wider"
                  style={{
                    borderColor: "var(--md-border)",
                    backgroundColor: "var(--md-surface-subtle)",
                    color: "var(--md-text-muted)",
                  }}
                >
                  <span>Upcoming</span>
                  <span className="md-tabular">{upcoming.length}</span>
                </div>
              )}
              <DeadlineTable items={upcoming} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
