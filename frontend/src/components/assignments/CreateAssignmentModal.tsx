import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, X } from "lucide-react";
import { Button } from "../common/Button";
import { IconButton } from "../common/IconButton";
import { createAssignmentApi } from "../../services/assignments.api";
import type {
  AssignmentFormOptions,
  AssignmentRecord,
  AssignmentTaskType,
} from "../../types/assignment";

interface CreateAssignmentModalProps {
  open: boolean;
  options: AssignmentFormOptions | null;
  onClose: () => void;
  onCreated: (assignment: AssignmentRecord) => void;
}

const TASK_TYPES: AssignmentTaskType[] = [
  "ASSIGNMENT",
  "LAB",
  "HOMEWORK",
  "PROJECT",
  "QUIZ",
  "CA_TASK",
  "OTHER",
];

const INPUT_CLASS =
  "w-full rounded-lg border px-3 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]";

export function CreateAssignmentModal({
  open,
  options,
  onClose,
  onCreated,
}: CreateAssignmentModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [taskType, setTaskType] = useState<AssignmentTaskType>("ASSIGNMENT");
  const [subjectId, setSubjectId] = useState("");
  const [selectedDivIds, setSelectedDivIds] = useState<string[]>([]);
  const [selectedResourceIds, setSelectedResourceIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED">("DRAFT");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !options) return;
    setError(null);
    if (!subjectId || !options.subjects.some((s) => s.id === subjectId)) {
      setSubjectId(options.subjects[0]?.id ?? "");
      setSelectedDivIds([]);
      setSelectedResourceIds([]);
    }
  }, [open, options, subjectId]);

  const activeSubject = useMemo(
    () => (options?.subjects ?? []).find((s) => s.id === subjectId) ?? null,
    [options, subjectId]
  );

  const matchingDivisions = useMemo(() => {
    if (!activeSubject) return [];
    return (options?.divisions ?? []).filter(
      (d) =>
        d.institutionId === activeSubject.institutionId &&
        d.departmentId === activeSubject.departmentId
    );
  }, [options, activeSubject]);

  const matchingResources = useMemo(() => {
    if (!activeSubject) return [];
    return (options?.resources ?? []).filter(
      (r) =>
        r.institutionId === activeSubject.institutionId &&
        r.subjectId === activeSubject.id
    );
  }, [options, activeSubject]);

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

  const toggleDivision = (id: string) => {
    setSelectedDivIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleResource = (id: string) => {
    setSelectedResourceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleReset = () => {
    setTitle("");
    setDescription("");
    setTaskType("ASSIGNMENT");
    setSelectedDivIds([]);
    setSelectedResourceIds([]);
    setDueDate("");
    setPublishedAt("");
    setStatus("DRAFT");
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 3) {
      setError("Assignment title must be at least 3 characters.");
      return;
    }
    if (!subjectId) {
      setError("Please select a subject.");
      return;
    }
    if (selectedDivIds.length === 0) {
      setError("Select at least one target division.");
      return;
    }
    if (!dueDate) {
      setError("Please set a due date.");
      return;
    }

    const dueIso = new Date(dueDate).toISOString();
    const pubIso = publishedAt ? new Date(publishedAt).toISOString() : undefined;

    if (pubIso && new Date(dueIso) <= new Date(pubIso)) {
      setError("Due date must be later than the publication date.");
      return;
    }

    setIsSubmitting(true);
    const res = await createAssignmentApi({
      title: title.trim(),
      description: description.trim() || undefined,
      taskType,
      subjectId,
      divisionIds: selectedDivIds,
      dueDate: dueIso,
      status,
      publishedAt: status === "PUBLISHED" ? pubIso : undefined,
      resourceIds: selectedResourceIds.length > 0 ? selectedResourceIds : undefined,
    });
    setIsSubmitting(false);

    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to create assignment.");
      return;
    }

    handleReset();
    onCreated(res.data);
    onClose();
  };

  const inputStyle = {
    backgroundColor: "var(--mgr-surface-subtle)",
    borderColor: "var(--mgr-border)",
    color: "var(--mgr-text-primary)",
  };

  const hasOptions =
    (options?.subjects.length ?? 0) > 0 && (options?.divisions.length ?? 0) > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-assignment-title"
    >
      <div
        className="mgr-backdrop absolute inset-0"
        style={{ backgroundColor: "var(--mgr-overlay)" }}
        onClick={() => !isSubmitting && onClose()}
      />

      <div
        className="mgr-dialog relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border p-6 shadow-2xl shadow-black/40"
        style={{
          backgroundColor: "var(--mgr-surface)",
          borderColor: "var(--mgr-border-hover)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="create-assignment-title"
              className="text-base font-semibold tracking-tight"
              style={{ color: "var(--mgr-text-primary)" }}
            >
              Create Assignment
            </h2>
            <p
              className="mt-1 text-xs"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              Create once and distribute to one or more authorised divisions.
            </p>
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

        {!hasOptions ? (
          <p
            className="mt-5 rounded-xl border p-4 text-xs leading-relaxed"
            style={{
              backgroundColor: "var(--mgr-surface-subtle)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-secondary)",
            }}
          >
            No active subjects or divisions are available in your authorised
            scope yet.
          </p>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="asg-title"
                className="text-xs font-medium"
                style={{ color: "var(--mgr-text-secondary)" }}
              >
                Title *
              </label>
              <input
                id="asg-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. ER Diagram Lab Assignment"
                className={`${INPUT_CLASS} h-9`}
                style={inputStyle}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="asg-desc"
                className="text-xs font-medium"
                style={{ color: "var(--mgr-text-secondary)" }}
              >
                Description / Instructions
              </label>
              <textarea
                id="asg-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Outline expectations, format, or submission instructions…"
                className={`${INPUT_CLASS} resize-y py-2`}
                style={inputStyle}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="asg-subject"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Subject *
                </label>
                <select
                  id="asg-subject"
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setSelectedDivIds([]);
                    setSelectedResourceIds([]);
                  }}
                  className={`${INPUT_CLASS} h-9`}
                  style={inputStyle}
                >
                  {options?.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name} ({s.academicYear})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="asg-type"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Task Type
                </label>
                <select
                  id="asg-type"
                  value={taskType}
                  onChange={(e) =>
                    setTaskType(e.target.value as AssignmentTaskType)
                  }
                  className={`${INPUT_CLASS} h-9`}
                  style={inputStyle}
                >
                  {TASK_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Target divisions */}
            <div className="space-y-1.5">
              <span
                className="text-xs font-medium"
                style={{ color: "var(--mgr-text-secondary)" }}
              >
                Target Division(s) *
              </span>
              {matchingDivisions.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--mgr-text-muted)" }}>
                  No divisions match this subject&apos;s department.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {matchingDivisions.map((div) => {
                    const checked = selectedDivIds.includes(div.id);
                    return (
                      <button
                        key={div.id}
                        type="button"
                        onClick={() => toggleDivision(div.id)}
                        className="mgr-press cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium"
                        style={{
                          backgroundColor: checked
                            ? "var(--mgr-blue-soft)"
                            : "var(--mgr-surface-subtle)",
                          borderColor: checked
                            ? "var(--mgr-blue-border)"
                            : "var(--mgr-border)",
                          color: checked
                            ? "var(--mgr-blue)"
                            : "var(--mgr-text-secondary)",
                        }}
                      >
                        {div.department.code} • {div.name} ({div.academicYear})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Optional existing resource attachment references */}
            {matchingResources.length > 0 && (
              <div className="space-y-1.5">
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Attach Existing Resources (Optional)
                </span>
                <div className="flex flex-wrap gap-2">
                  {matchingResources.map((res) => {
                    const checked = selectedResourceIds.includes(res.id);
                    return (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => toggleResource(res.id)}
                        className="mgr-press cursor-pointer rounded-lg border px-2.5 py-1 text-xs"
                        style={{
                          backgroundColor: checked
                            ? "var(--mgr-blue-soft)"
                            : "var(--mgr-surface-subtle)",
                          borderColor: checked
                            ? "var(--mgr-blue-border)"
                            : "var(--mgr-border)",
                          color: checked
                            ? "var(--mgr-blue)"
                            : "var(--mgr-text-secondary)",
                        }}
                      >
                        {res.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="asg-status"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Publication Status
                </label>
                <select
                  id="asg-status"
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as "DRAFT" | "PUBLISHED")
                  }
                  className={`${INPUT_CLASS} h-9`}
                  style={inputStyle}
                >
                  <option value="DRAFT">Save as Draft</option>
                  <option value="PUBLISHED">Publish Immediately</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="asg-due"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Due Date *
                </label>
                <input
                  id="asg-due"
                  type="datetime-local"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={`${INPUT_CLASS} h-9`}
                  style={inputStyle}
                />
              </div>
            </div>

            {status === "PUBLISHED" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="asg-pub-date"
                  className="text-xs font-medium"
                  style={{ color: "var(--mgr-text-secondary)" }}
                >
                  Publication Date (Optional — defaults to now)
                </label>
                <input
                  id="asg-pub-date"
                  type="datetime-local"
                  value={publishedAt}
                  onChange={(e) => setPublishedAt(e.target.value)}
                  className={`${INPUT_CLASS} h-9`}
                  style={inputStyle}
                />
              </div>
            )}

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
                {status === "PUBLISHED" ? "Publish Assignment" : "Save Draft"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
