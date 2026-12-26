import { Megaphone } from "lucide-react";
import type { DashboardAnnouncementItem } from "../../types/dashboard";

interface RecentAnnouncementsSectionProps {
  items: readonly DashboardAnnouncementItem[];
  isLoading?: boolean;
  error?: string | null;
}

function formatPublishedDate(iso: string): string {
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

export function RecentAnnouncementsSection({
  items,
  isLoading = false,
  error = null,
}: RecentAnnouncementsSectionProps) {
  return (
    <section
      className="md-card flex flex-col overflow-hidden rounded-xl"
      aria-labelledby="recent-announcements-heading"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"
        style={{ borderColor: "var(--md-border)" }}
      >
        <div className="flex items-center gap-2.5">
          <Megaphone
            className="h-4 w-4 shrink-0"
            style={{ color: "var(--md-rose)" }}
            strokeWidth={1.8}
          />
          <h2
            id="recent-announcements-heading"
            className="text-sm font-semibold tracking-tight"
            style={{ color: "var(--md-text-primary)" }}
          >
            Recent Announcements
          </h2>
        </div>

        {!isLoading && !error && (
          <span
            className="md-tabular text-xs"
            style={{ color: "var(--md-text-muted)" }}
          >
            {items.length} shown
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="divide-y" style={{ borderColor: "var(--md-border)" }}>
          {[0, 1, 2].map((key) => (
            <div key={key} className="space-y-2 px-5 py-4">
              <div className="md-skeleton h-4 w-44 rounded" />
              <div className="md-skeleton h-3 w-full rounded" />
              <div className="md-skeleton h-3 w-24 rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="px-5 py-10 text-center">
          <p className="text-sm" style={{ color: "var(--md-text-secondary)" }}>
            Unable to load recent announcements.
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="text-sm" style={{ color: "var(--md-text-secondary)" }}>
            No published announcements within your scope yet.
          </p>
        </div>
      ) : (
        <ul className="flex-1">
          {items.map((item, idx) => (
            <li
              key={item.id}
              className="md-row px-5 py-4"
              style={
                idx < items.length - 1
                  ? { borderBottom: "1px solid var(--md-border)" }
                  : undefined
              }
            >
              <div className="flex items-start justify-between gap-3">
                <h3
                  className="text-sm font-medium leading-snug"
                  style={{ color: "var(--md-text-primary)" }}
                >
                  {item.title}
                </h3>
                <time
                  dateTime={item.publishedAt}
                  className="md-tabular shrink-0 text-[11px]"
                  style={{ color: "var(--md-text-muted)" }}
                >
                  {formatPublishedDate(item.publishedAt)}
                </time>
              </div>
              <p
                className="mt-1.5 text-xs leading-relaxed"
                style={{ color: "var(--md-text-secondary)" }}
              >
                {item.preview}
              </p>
              <div className="mt-2.5">
                <span
                  className="inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium tracking-wide"
                  style={{
                    backgroundColor: "var(--md-surface-subtle)",
                    borderColor: "var(--md-border)",
                    color: "var(--md-text-secondary)",
                  }}
                >
                  {item.targetLabel}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
