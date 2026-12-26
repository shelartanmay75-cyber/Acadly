import { useEffect, useMemo, useState, type FormEvent } from "react";
import { EntityFormModal } from "../academics/EntityFormModal";
import {
  createExaminationApi,
  updateExaminationApi,
} from "../../services/examinations.api";
import type {
  ExaminationDivisionOption,
  ExaminationItem,
  ExaminationSubjectOption,
  ExaminationType,
  ExaminationTypeOption,
} from "../../types/examination";

export type ExaminationModalMode = "create" | "edit" | "reschedule";

interface ExaminationModalProps {
  open: boolean;
  mode: ExaminationModalMode;
  exam: ExaminationItem | null;
  divisions: ExaminationDivisionOption[];
  subjects: ExaminationSubjectOption[];
  examTypes: ExaminationTypeOption[];
  defaultDivisionId?: string;
  defaultDate?: string;
  onClose: () => void;
  onSaved: () => void;
}

const INPUT_CLASS =
  "h-9 w-full rounded-lg border px-3 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]";

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function ExaminationModal({
  open,
  mode,
  exam,
  divisions,
  subjects,
  examTypes,
  defaultDivisionId,
  defaultDate,
  onClose,
  onSaved,
}: ExaminationModalProps) {
  const [title, setTitle] = useState("");
  const [examType, setExamType] = useState<ExaminationType>("CA");
  const [divisionId, setDivisionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [examDate, setExamDate] = useState(getTodayIsoDate());
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("11:30");
  const [venue, setVenue] = useState("");
  const [instructions, setInstructions] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedDivision = useMemo(
    () => divisions.find((d) => d.id === divisionId) ?? null,
    [divisions, divisionId]
  );

  const matchingSubjects = useMemo(() => {
    if (!selectedDivision) return [];
    return subjects.filter(
      (s) =>
        s.institutionId === selectedDivision.institutionId &&
        s.departmentId === selectedDivision.departmentId
    );
  }, [subjects, selectedDivision]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (exam && (mode === "edit" || mode === "reschedule")) {
      setTitle(exam.title);
      setExamType(exam.examType);
      setDivisionId(exam.divisionId);
      setSubjectId(exam.subjectId);
      setExamDate(exam.examDate);
      setStartTime(exam.startTime);
      setEndTime(exam.endTime ?? "");
      setVenue(exam.venue ?? "");
      setInstructions(exam.instructions ?? "");
    } else {
      const initialDivId =
        defaultDivisionId && divisions.some((d) => d.id === defaultDivisionId)
          ? defaultDivisionId
          : (divisions[0]?.id ?? "");
      const initialDiv = divisions.find((d) => d.id === initialDivId) ?? null;
      const initialSubs = initialDiv
        ? subjects.filter(
            (s) =>
              s.institutionId === initialDiv.institutionId &&
              s.departmentId === initialDiv.departmentId
          )
        : [];

      setTitle("");
      setExamType(examTypes[0]?.value ?? "CA");
      setDivisionId(initialDivId);
      setSubjectId(initialSubs[0]?.id ?? "");
      setExamDate(defaultDate ?? getTodayIsoDate());
      setStartTime("10:00");
      setEndTime("11:30");
      setVenue("");
      setInstructions("");
    }
  }, [open, mode, exam, divisions, subjects, examTypes, defaultDivisionId, defaultDate]);

  useEffect(() => {
    if (mode !== "create") return;
    if (matchingSubjects.length === 0) {
      setSubjectId("");
      return;
    }
    if (!matchingSubjects.some((s) => s.id === subjectId)) {
      setSubjectId(matchingSubjects[0].id);
    }
  }, [mode, matchingSubjects, subjectId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "reschedule" && exam) {
      if (!examDate || !startTime) {
        setError("Date and start time are required.");
        return;
      }
      if (endTime && endTime <= startTime) {
        setError("End time must be after start time.");
        return;
      }
      setIsSubmitting(true);
      const res = await updateExaminationApi(exam.id, {
        examDate,
        startTime,
        endTime: endTime.trim() || null,
        venue: venue.trim() || null,
      });
      setIsSubmitting(false);
      if (res.error) {
        setError(res.error.message);
        return;
      }
      onSaved();
      onClose();
      return;
    }

    if (!title.trim()) {
      setError("Examination title is required.");
      return;
    }
    if (!divisionId) {
      setError("Please select a target division.");
      return;
    }
    if (!subjectId) {
      setError("Please select a subject.");
      return;
    }
    if (!examDate || !startTime) {
      setError("Examination date and start time are required.");
      return;
    }
    if (endTime && endTime <= startTime) {
      setError("End time must be after start time.");
      return;
    }

    setIsSubmitting(true);
    const res =
      mode === "edit" && exam
        ? await updateExaminationApi(exam.id, {
            title: title.trim(),
            examType,
            subjectId,
            examDate,
            startTime,
            endTime: endTime.trim() || null,
            venue: venue.trim() || null,
            instructions: instructions.trim() || null,
          })
        : await createExaminationApi({
            title: title.trim(),
            examType,
            divisionId,
            subjectId,
            examDate,
            startTime,
            endTime: endTime.trim() || undefined,
            venue: venue.trim() || undefined,
            instructions: instructions.trim() || undefined,
          });
    setIsSubmitting(false);

    if (res.error) {
      setError(res.error.message);
      return;
    }

    onSaved();
    onClose();
  };

  const inputStyle = {
    backgroundColor: "var(--mgr-surface-subtle)",
    borderColor: "var(--mgr-border)",
    color: "var(--mgr-text-primary)",
  };

  const modalTitle =
    mode === "reschedule"
      ? "Reschedule Examination"
      : mode === "edit"
        ? "Edit Examination"
        : "Schedule Examination";

  const modalSubtitle =
    mode === "reschedule" && exam
      ? `${exam.title} • ${exam.subject.code} • Div ${exam.division.name} (Previously ${exam.examDate} at ${exam.startTime})`
      : mode === "edit" && exam
        ? `${exam.division.department.code} • Division ${exam.division.name} (${exam.division.academicYear})`
        : "Create a Class Assessment, practical, or semester examination for a division.";

  return (
    <EntityFormModal
      open={open}
      title={modalTitle}
      subtitle={modalSubtitle}
      submitLabel={
        mode === "reschedule"
          ? "Save New Schedule"
          : mode === "edit"
            ? "Save Changes"
            : "Schedule Exam"
      }
      isSubmitting={isSubmitting}
      error={error}
      onClose={onClose}
      onSubmit={(e) => void handleSubmit(e)}
    >
      {mode !== "reschedule" && (
        <>
          <div className="space-y-1.5">
            <label
              className="text-xs font-medium"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              Examination Title *
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. CA-1 DBMS Normalization Quiz"
              className={INPUT_CLASS}
              style={inputStyle}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--mgr-text-secondary)" }}
              >
                Examination Type *
              </label>
              <select
                required
                value={examType}
                onChange={(e) => setExamType(e.target.value as ExaminationType)}
                className={INPUT_CLASS}
                style={inputStyle}
              >
                {examTypes.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium"
                style={{ color: "var(--mgr-text-secondary)" }}
              >
                Target Division *
              </label>
              <select
                required
                disabled={mode === "edit"}
                value={divisionId}
                onChange={(e) => setDivisionId(e.target.value)}
                className={`${INPUT_CLASS} disabled:opacity-60`}
                style={inputStyle}
              >
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.department.code} • Div {d.name} ({d.academicYear})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              className="text-xs font-medium"
              style={{ color: "var(--mgr-text-secondary)" }}
            >
              Subject *
            </label>
            <select
              required
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className={INPUT_CLASS}
              style={inputStyle}
            >
              {matchingSubjects.length === 0 ? (
                <option value="">No active subjects in department</option>
              ) : (
                matchingSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))
              )}
            </select>
          </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label
            className="text-xs font-medium"
            style={{ color: "var(--mgr-text-secondary)" }}
          >
            Date *
          </label>
          <input
            type="date"
            required
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className={INPUT_CLASS}
            style={inputStyle}
          />
        </div>
        <div className="space-y-1.5">
          <label
            className="text-xs font-medium"
            style={{ color: "var(--mgr-text-secondary)" }}
          >
            Start Time *
          </label>
          <input
            type="time"
            required
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className={INPUT_CLASS}
            style={inputStyle}
          />
        </div>
        <div className="space-y-1.5">
          <label
            className="text-xs font-medium"
            style={{ color: "var(--mgr-text-secondary)" }}
          >
            End Time
          </label>
          <input
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className={INPUT_CLASS}
            style={inputStyle}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          className="text-xs font-medium"
          style={{ color: "var(--mgr-text-secondary)" }}
        >
          Venue / Hall
        </label>
        <input
          type="text"
          maxLength={120}
          value={venue}
          onChange={(e) => setVenue(e.target.value)}
          placeholder="e.g. Exam Hall B / Computer Lab 3"
          className={INPUT_CLASS}
          style={inputStyle}
        />
      </div>

      {mode !== "reschedule" && (
        <div className="space-y-1.5">
          <label
            className="text-xs font-medium"
            style={{ color: "var(--mgr-text-secondary)" }}
          >
            Instructions / Notes
          </label>
          <textarea
            rows={3}
            maxLength={2000}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Syllabus coverage, allowed materials, reporting time…"
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]"
            style={inputStyle}
          />
        </div>
      )}
    </EntityFormModal>
  );
}
