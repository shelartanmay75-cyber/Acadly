import { useEffect, type FormEvent, type ReactNode } from "react";
import { AlertCircle, X } from "lucide-react";
import { Button } from "../common/Button";
import { IconButton } from "../common/IconButton";

interface EntityFormModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  submitLabel: string;
  isSubmitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  children: ReactNode;
}

export function EntityFormModal({
  open,
  title,
  subtitle,
  submitLabel,
  isSubmitting,
  error,
  onClose,
  onSubmit,
  children,
}: EntityFormModalProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entity-modal-title"
    >
      <div
        className="mgr-backdrop absolute inset-0"
        style={{ backgroundColor: "var(--mgr-overlay)" }}
        onClick={() => !isSubmitting && onClose()}
      />

      <div
        className="mgr-dialog relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-6 shadow-2xl shadow-black/40"
        style={{
          backgroundColor: "var(--mgr-surface)",
          borderColor: "var(--mgr-border-hover)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="entity-modal-title"
              className="text-base font-semibold tracking-tight"
              style={{ color: "var(--mgr-text-primary)" }}
            >
              {title}
            </h2>
            {subtitle && (
              <p
                className="mt-1 text-xs"
                style={{ color: "var(--mgr-text-secondary)" }}
              >
                {subtitle}
              </p>
            )}
          </div>
          <IconButton
            label="Close dialog"
            size="sm"
            onClick={onClose}
            disabled={isSubmitting}
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: "var(--mgr-rose-soft)",
              borderColor: "var(--mgr-rose-border)",
              color: "var(--mgr-text-primary)",
            }}
          >
            <AlertCircle
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--mgr-rose)" }}
            />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          {children}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
            >
              {submitLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
