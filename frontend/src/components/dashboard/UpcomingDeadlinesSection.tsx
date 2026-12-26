import { CalendarClock } from "lucide-react";

export type DeadlineStatus = "Due Soon" | "Scheduled" | "Draft";

export interface DeadlineItem {
  id: string;
  title: string;
  subject: string;
  dueDate: string;
  status: DeadlineStatus;
}

interface UpcomingDeadlinesSectionProps {
  items: readonly DeadlineItem[];
  isLoading?: boolean;
}

function getStatusBadgeStyle(status: DeadlineStatus) {
  if (status === "Due Soon") {
    return {
      backgroundColor: "var(--md-rose-soft)",
      borderColor: "var(--md-rose-border)",
      color: "var(--md-rose)",
    };
  }
  if (status === "Scheduled") {
    return {
      backgroundColor: "var(--md-blue-soft)",
      borderColor: "var(--md-blue-border)",
      color: "var(--md-blue)",
    };
  }
  return {
    backgroundColor: "var(--md-surface-subtle)",
    borderColor: "var(--md-border)",
    color: "var(--md-text-secondary)",
  };
}

export function UpcomingDeadlinesSection({
  items,
  isLoading = false,
}: UpcomingDeadlinesSectionProps) {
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

        <span
          className="rounded border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider"
          style={{
            backgroundColor: "var(--md-surface-subtle)",
            borderColor: "var(--md-border)",
            color: "var(--md-text-muted)",
          }}
        >
          Sample Placeholder
        </span>
      </div>

      {isLoading ? (
        <div className="divide-y" style={{ borderColor: "var(--md-border)" }}>
          {[0, 1, 2].map((key) => (
            <div key={key} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="space-y-2">
                <div className="md-skeleton h-4 w-48 rounded" />
                <div className="md-skeleton h-3 w-32 rounded" />
              </div>
              <div className="md-skeleton h-6 w-20 rounded-full" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="text-sm" style={{ color: "var(--md-text-secondary)" }}>
            No upcoming academic deadlines yet.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] border-collapse text-left">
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
                <th className="px-4 py-2.5 font-medium">Subject</th>
                <th className="px-4 py-2.5 font-medium">Due Date</th>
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
                    className="px-4 py-3.5 text-xs sm:text-sm"
                    style={{ color: "var(--md-text-secondary)" }}
                  >
                    {item.subject}
                  </td>
                  <td
                    className="md-tabular whitespace-nowrap px-4 py-3.5 text-xs sm:text-sm"
                    style={{ color: "var(--md-text-secondary)" }}
                  >
                    {item.dueDate}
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
      )}
    </section>
  );
}
