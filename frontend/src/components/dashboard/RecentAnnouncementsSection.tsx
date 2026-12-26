import { Megaphone } from "lucide-react";

export interface AnnouncementPreviewItem {
  id: string;
  title: string;
  preview: string;
  publishedDate: string;
}

interface RecentAnnouncementsSectionProps {
  items: readonly AnnouncementPreviewItem[];
  isLoading?: boolean;
}

export function RecentAnnouncementsSection({
  items,
  isLoading = false,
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
            <div key={key} className="space-y-2 px-5 py-4">
              <div className="md-skeleton h-4 w-44 rounded" />
              <div className="md-skeleton h-3 w-full rounded" />
              <div className="md-skeleton h-3 w-24 rounded" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="text-sm" style={{ color: "var(--md-text-secondary)" }}>
            No announcements published yet.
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
                  className="md-tabular shrink-0 text-[11px]"
                  style={{ color: "var(--md-text-muted)" }}
                >
                  {item.publishedDate}
                </time>
              </div>
              <p
                className="mt-1.5 text-xs leading-relaxed"
                style={{ color: "var(--md-text-secondary)" }}
              >
                {item.preview}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
