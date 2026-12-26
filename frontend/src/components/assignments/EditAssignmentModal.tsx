import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AssignmentAttachmentsManager } from "./AssignmentAttachmentsManager";
import { EntityFormModal } from "../academics/EntityFormModal";
import { updateAssignmentApi } from "../../services/assignments.api";
import type {
  AssignmentFormOptions,
  AssignmentRecord,
  AssignmentTaskType,
} from "../../types/assignment";

interface EditAssignmentModalProps {
  assignment: AssignmentRecord | null;
  options: AssignmentFormOptions | null;
  onClose: () => void;
  onUpdated: (assignment: AssignmentRecord) => void;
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

function toDateTimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const INPUT_CLASS =
  "w-full rounded-lg border px-3 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]";

export function EditAssignmentModal({
  assignment,
  options,
  onClose,
  onUpdated,
}: EditAssignmentModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [taskType, setTaskType] = useState<AssignmentTaskType>("ASSIGNMENT");
  const [subjectId, setSubjectId] = useState("");
  const [selectedDivIds, setSelectedDivIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!assignment) return;
    setError(null);
    setTitle(assignment.title);
    setDescription(assignment.description ?? "");
    setTaskType(assignment.taskType);
    setSubjectId(assignment.subject.id);
    setSelectedDivIds(assignment.divisions.map((d) => d.id));
    setDueDate(toDateTimeLocal(assignment.dueDate));
  }, [assignment]);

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

  const toggleDivision = (id: string) => {
    setSelectedDivIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!assignment) return;
    setError(null);

    if (title.trim().length < 3) {
      setError("Title must be at least 3 characters.");
      return;
    }
    if (selectedDivIds.length === 0) {
      setError("Select at least one target division.");
      return;
    }
    if (!dueDate) {
      setError("A valid due date is required.");
      return;
    }

    setIsSubmitting(true);
    const res = await updateAssignmentApi(assignment.id, {
      title: title.trim(),
      description: description.trim() || null,
      taskType,
      subjectId,
      divisionIds: selectedDivIds,
      dueDate: new Date(dueDate).toISOString(),
    });
    setIsSubmitting(false);

    if (res.error || !res.data) {
      setError(res.error?.message ?? "Unable to update assignment.");
      return;
    }

    onUpdated(res.data);
    onClose();
  };

  const inputStyle = {
    backgroundColor: "var(--mgr-surface-subtle)",
    borderColor: "var(--mgr-border)",
    color: "var(--mgr-text-primary)",
  };

  return (
    <EntityFormModal
      open={assignment !== null}
      title="Edit Assignment"
      subtitle="Changes preserve assignment identity and existing student completion history."
      submitLabel="Save Changes"
      isSubmitting={isSubmitting}
      error={error}
      onClose={onClose}
      onSubmit={(e) => void handleSubmit(e)}
    >
      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
          Title *
        </label>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={`${INPUT_CLASS} h-9`}
          style={inputStyle}
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
          Description / Instructions
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={`${INPUT_CLASS} resize-y py-2`}
          style={inputStyle}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
            Subject *
          </label>
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setSelectedDivIds([]);
            }}
            className={`${INPUT_CLASS} h-9`}
            style={inputStyle}
          >
            {options?.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
            Task Type
          </label>
          <select
            value={taskType}
            onChange={(e) => setTaskType(e.target.value as AssignmentTaskType)}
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

      <div className="space-y-1.5">
        <span className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
          Target Division(s) *
        </span>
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
                {div.department.code} • {div.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
          Due Date *
        </label>
        <input
          type="datetime-local"
          required
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className={`${INPUT_CLASS} h-9`}
          style={inputStyle}
        />
      </div>

      {assignment && (
        <div
          className="border-t pt-4"
          style={{ borderColor: "var(--mgr-border)" }}
        >
          <AssignmentAttachmentsManager
            assignmentId={assignment.id}
            readOnly={assignment.status === "ARCHIVED"}
          />
        </div>
      )}
    </EntityFormModal>
  );
}
