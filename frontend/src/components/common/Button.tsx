import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs rounded-lg gap-1.5",
  md: "h-9 px-4 text-sm rounded-lg gap-2",
  lg: "h-11 px-5 text-sm rounded-xl gap-2",
};

function getVariantStyle(variant: ButtonVariant) {
  switch (variant) {
    case "primary":
      return {
        backgroundColor: "var(--mgr-blue)",
        borderColor: "transparent",
        color: "#ffffff",
      };
    case "danger":
      return {
        backgroundColor: "var(--mgr-rose)",
        borderColor: "transparent",
        color: "#ffffff",
      };
    case "ghost":
      return {
        backgroundColor: "transparent",
        borderColor: "transparent",
        color: "var(--mgr-text-secondary)",
      };
    default:
      return {
        backgroundColor: "var(--mgr-surface)",
        borderColor: "var(--mgr-border)",
        color: "var(--mgr-text-primary)",
      };
  }
}

export function Button({
  variant = "secondary",
  size = "md",
  isLoading = false,
  leftIcon,
  disabled,
  className = "",
  style,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={`mgr-press inline-flex cursor-pointer items-center justify-center border font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mgr-blue)] ${SIZE_CLASSES[size]} ${className}`}
      style={{ ...getVariantStyle(variant), ...style }}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        leftIcon
      )}
      {children}
    </button>
  );
}
