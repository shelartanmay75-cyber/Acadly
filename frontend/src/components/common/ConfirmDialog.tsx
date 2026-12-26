import { useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "./Button";
import { IconButton } from "./IconButton";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  isBusy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isBusy) {
        onCancel();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, isBusy, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-description"
    >
      <div
        className="mgr-backdrop absolute inset-0"
        style={{ backgroundColor: "var(--mgr-overlay)" }}
        onClick={() => !isBusy && onCancel()}
      />

      <div
        className="mgr-dialog relative w-full max-w-sm rounded-2xl border p-6 shadow-2xl shadow-black/40"
        style={{
          backgroundColor: "var(--mgr-surface)",
          borderColor: "var(--mgr-border-hover)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2
            id="confirm-dialog-title"
            className="text-base font-semibold tracking-tight"
            style={{ color: "var(--mgr-text-primary)" }}
          >
            {title}
          </h2>
          <IconButton
            label="Close dialog"
            size="sm"
            onClick={onCancel}
            disabled={isBusy}
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        <p
          id="confirm-dialog-description"
          className="mt-2 text-sm leading-relaxed"
          style={{ color: "var(--mgr-text-secondary)" }}
        >
          {description}
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <Button variant="secondary" size="sm" onClick={onCancel} disabled={isBusy}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            size="sm"
            isLoading={isBusy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
