import type { ButtonHTMLAttributes, ReactNode } from "react";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: "sm" | "md";
  subtle?: boolean;
  children: ReactNode;
}

export function IconButton({
  label,
  size = "md",
  subtle = true,
  className = "",
  style,
  children,
  type = "button",
  ...props
}: IconButtonProps) {
  const sizeClass = size === "sm" ? "h-8 w-8" : "h-9 w-9";

  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`mgr-press relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mgr-blue)] ${sizeClass} ${className}`}
      style={{
        backgroundColor: subtle ? "transparent" : "var(--mgr-surface)",
        borderColor: subtle ? "transparent" : "var(--mgr-border)",
        color: "var(--mgr-text-secondary)",
        ...style,
      }}
      {...props}
    >
      {children}
    </button>
  );
}
