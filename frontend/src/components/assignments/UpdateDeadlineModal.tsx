import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { EntityFormModal } from "../academics/EntityFormModal";
import { updateAssignmentDeadlineApi } from "../../services/assignments.api";
import type {
  AssignmentRecord,
  DeadlineUpdateResult,
} from "../../types/assignment";

interface UpdateDeadlineModalProps {
  assignment: AssignmentRecord | null;
  onClose: () => void;
  onUpdated: (result: DeadlineUpdateResult) => void;
}

function toDateTimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatReadable(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function UpdateDeadlineModal({
  assignment,
  onClose,
  onUpdated,
}: UpdateDeadlineModalProps) {
  const [newDueDate, setNewDueDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!assignment) return;
    setError(null);
    setNewDueDate(toDateTimeLocal(assignment.dueDate));
  }, [assignment]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!assignment) return;
    setError(null);

    if (!newDueDate) {
      setError("Please select a valid new deadline.");
      return;
    }

    setIsSubmitting(true);
    const res = await updateAssignmentDeadlineApi(
      assignment.id,
      new Date(newDueDate).toISOString()
    );
    setIsSubmitting(false);

    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to update deadline.");
      return;
    }

    onUpdated(res.data);
    onClose();
  };

  return (
    <EntityFormModal
      open={assignment !== null}
      title="Update Deadline"
      subtitle={
        assignment
          ? `Recorded in activity logs for "${assignment.title}".`
          : undefined
      }
      submitLabel="Update Deadline"
      isSubmitting={isSubmitting}
      error={error}
      onClose={onClose}
      onSubmit={(e) => void handleSubmit(e)}
    >
      {assignment && (
        <div
          className="grid grid-cols-1 gap-3 rounded-xl border p-3.5 text-xs sm:grid-cols-[1fr_auto_1fr] sm:items-center"
          style={{
            backgroundColor: "var(--mgr-surface-subtle)",
            borderColor: "var(--mgr-border)",
          }}
        >
          <div>
            <p
              className="text-[10px] font-medium uppercase tracking-wider"
              style={{ color: "var(--mgr-text-muted)" }}
            >
              Current Deadline
            </p>
            <p
              className="mt-1 font-medium tabular-nums"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              {formatReadable(assignment.dueDate)}
            </p>
          </div>
          <ArrowRight
            className="hidden h-3.5 w-3.5 sm:block"
            style={{ color: "var(--mgr-text-muted)" }}
          />
          <div>
            <p
              className="text-[10px] font-medium uppercase tracking-wider"
              style={{ color: "var(--mgr-blue)" }}
            >
              New Deadline
            </p>
            <p
              className="mt-1 font-medium tabular-nums"
              style={{ color: "var(--mgr-text-primary)" }}
            >
              {newDueDate ? formatReadable(new Date(newDueDate).toISOString()) : "—"}
            </p>
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor="deadline-input"
          className="text-xs font-medium"
          style={{ color: "var(--mgr-text-secondary)" }}
        >
          New Due Date *
        </label>
        <input
          id="deadline-input"
          type="datetime-local"
          required
          value={newDueDate}
          onChange={(e) => setNewDueDate(e.target.value)}
          className="h-9 w-full rounded-lg border px-3 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]"
          style={{
            backgroundColor: "var(--mgr-surface-subtle)",
            borderColor: "var(--mgr-border)",
            color: "var(--mgr-text-primary)",
          }}
        />
      </div>
    </EntityFormModal>
  );
}
