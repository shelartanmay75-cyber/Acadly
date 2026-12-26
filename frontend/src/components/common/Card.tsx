import type { ReactNode } from "react";

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = "" }: CardProps) {
  return (
    <div
      className={`rounded-xl border transition-colors ${className}`}
      style={{
        backgroundColor: "var(--mgr-surface)",
        borderColor: "var(--mgr-border)",
      }}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = "" }: CardProps) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 ${className}`}
      style={{ borderColor: "var(--mgr-border)" }}
    >
      {children}
    </div>
  );
}

export function CardContent({ children, className = "" }: CardProps) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}
