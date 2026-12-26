import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "blue" | "rose" | "success" | "warning";

interface StatusBadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

function getToneStyle(tone: BadgeTone) {
  switch (tone) {
    case "blue":
      return {
        backgroundColor: "var(--mgr-blue-soft)",
        borderColor: "var(--mgr-blue-border)",
        color: "var(--mgr-blue)",
      };
    case "rose":
      return {
        backgroundColor: "var(--mgr-rose-soft)",
        borderColor: "var(--mgr-rose-border)",
        color: "var(--mgr-rose)",
      };
    case "success":
      return {
        backgroundColor: "var(--mgr-success-soft)",
        borderColor: "var(--mgr-success-border)",
        color: "var(--mgr-success)",
      };
    case "warning":
      return {
        backgroundColor: "var(--mgr-warning-soft)",
        borderColor: "var(--mgr-warning-border)",
        color: "var(--mgr-warning)",
      };
    default:
      return {
        backgroundColor: "var(--mgr-surface-subtle)",
        borderColor: "var(--mgr-border)",
        color: "var(--mgr-text-secondary)",
      };
  }
}

export function StatusBadge({
  tone = "neutral",
  children,
  className = "",
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${className}`}
      style={getToneStyle(tone)}
    >
      {children}
    </span>
  );
}
