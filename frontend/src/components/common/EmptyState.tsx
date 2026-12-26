import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div
        className="flex h-12 w-12 items-center justify-center rounded-xl border"
        style={{
          backgroundColor: "var(--mgr-surface-subtle)",
          borderColor: "var(--mgr-border)",
          color: "var(--mgr-text-secondary)",
        }}
        aria-hidden="true"
      >
        {icon}
      </div>

      <h2
        className="mt-4 text-sm font-semibold tracking-tight"
        style={{ color: "var(--mgr-text-primary)" }}
      >
        {title}
      </h2>

      <p
        className="mt-1.5 max-w-sm text-xs leading-relaxed sm:text-sm"
        style={{ color: "var(--mgr-text-secondary)" }}
      >
        {description}
      </p>

      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
