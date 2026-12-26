import type { LucideIcon } from "lucide-react";

export type StatAccent = "neutral" | "blue" | "rose";

interface DashboardStatCardProps {
  label: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  accent?: StatAccent;
  isPlaceholder?: boolean;
  isLoading?: boolean;
}

export function DashboardStatCard({
  label,
  value,
  caption,
  icon: Icon,
  accent = "neutral",
  isPlaceholder = true,
  isLoading = false,
}: DashboardStatCardProps) {
  const iconStyle =
    accent === "blue"
      ? {
          backgroundColor: "var(--md-blue-soft)",
          borderColor: "var(--md-blue-border)",
          color: "var(--md-blue)",
        }
      : accent === "rose"
        ? {
            backgroundColor: "var(--md-rose-soft)",
            borderColor: "var(--md-rose-border)",
            color: "var(--md-rose)",
          }
        : {
            backgroundColor: "var(--md-surface-subtle)",
            borderColor: "var(--md-border)",
            color: "var(--md-text-secondary)",
          };

  if (isLoading) {
    return (
      <div
        className="md-card rounded-xl p-5"
        aria-busy="true"
        aria-label={`Loading ${label}`}
      >
        <div className="flex items-center justify-between">
          <div className="md-skeleton h-3.5 w-28 rounded" />
          <div className="md-skeleton h-8 w-8 rounded-lg" />
        </div>
        <div className="md-skeleton mt-5 h-8 w-16 rounded-md" />
        <div className="md-skeleton mt-2.5 h-3 w-36 rounded" />
      </div>
    );
  }

  return (
    <article className="md-card md-card-interactive flex flex-col justify-between rounded-xl p-5">
      <div className="flex items-start justify-between gap-3">
        <p
          className="text-xs font-medium tracking-wide"
          style={{ color: "var(--md-text-secondary)" }}
        >
          {label}
        </p>
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
          style={iconStyle}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" strokeWidth={1.8} />
        </div>
      </div>

      <div className="mt-4 flex items-baseline gap-2.5">
        <span
          className="md-tabular text-3xl font-semibold tracking-tight leading-none"
          style={{
            color: isPlaceholder
              ? "var(--md-text-muted)"
              : "var(--md-text-primary)",
          }}
        >
          {value}
        </span>
        {isPlaceholder && (
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider border"
            style={{
              backgroundColor: "var(--md-surface-subtle)",
              borderColor: "var(--md-border)",
              color: "var(--md-text-muted)",
            }}
          >
            Placeholder
          </span>
        )}
      </div>

      <p
        className="mt-2.5 text-xs leading-relaxed"
        style={{ color: "var(--md-text-muted)" }}
      >
        {caption}
      </p>
    </article>
  );
}
