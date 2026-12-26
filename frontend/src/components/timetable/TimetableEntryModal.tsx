import { useEffect, useState, type FormEvent } from "react";
import { EntityFormModal } from "../academics/EntityFormModal";
import {
  createTimetableEntryApi,
  updateTimetableEntryApi,
} from "../../services/timetable.api";
import type { DayOfWeek, TimetableEntry, TimetableOptions } from "../../types/timetable";

const WEEKDAYS: readonly DayOfWeek[] = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

function formatDay(day: DayOfWeek): string {
  return day.charAt(0) + day.slice(1).toLowerCase();
}

interface TimetableEntryModalProps {
  open: boolean;
  entry: TimetableEntry | null;
  division: TimetableOptions["divisions"][number] | null;
  subjects: TimetableOptions["subjects"];
  defaultDay?: DayOfWeek;
  onClose: () => void;
  onSaved: () => void;
}

const INPUT_CLASS =
  "h-9 w-full rounded-lg border px-3 text-sm outline-none transition-colors focus:border-[var(--mgr-blue)]";

export function TimetableEntryModal({
  open,
  entry,
  division,
  subjects,
  defaultDay = "MONDAY",
  onClose,
  onSaved,
}: TimetableEntryModalProps) {
  const [subjectId, setSubjectId] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeek>(defaultDay);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [room, setRoom] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (entry) {
      setSubjectId(entry.subjectId);
      setDayOfWeek(entry.dayOfWeek);
      setStartTime(entry.startTime);
      setEndTime(entry.endTime);
      setRoom(entry.room ?? "");
    } else {
      setSubjectId(subjects[0]?.id ?? "");
      setDayOfWeek(defaultDay);
      setStartTime("09:00");
      setEndTime("10:00");
      setRoom("");
    }
  }, [open, entry, subjects, defaultDay]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!division) {
      setError("Select a division first.");
      return;
    }
    if (!subjectId) {
      setError("Please select a subject.");
      return;
    }
    if (endTime <= startTime) {
      setError("End time must be after start time.");
      return;
    }

    setIsSubmitting(true);
    const res = entry
      ? await updateTimetableEntryApi(entry.id, {
          subjectId,
          dayOfWeek,
          startTime,
          endTime,
          room: room.trim() || null,
        })
      : await createTimetableEntryApi({
          divisionId: division.id,
          subjectId,
          dayOfWeek,
          startTime,
          endTime,
          room: room.trim() || undefined,
          academicYear: division.academicYear,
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

  return (
    <EntityFormModal
      open={open}
      title={entry ? "Edit Timetable Entry" : "Add Timetable Entry"}
      subtitle={
        division
          ? `${division.department.code} • Division ${division.name} (${division.academicYear})`
          : undefined
      }
      submitLabel={entry ? "Save Changes" : "Add Entry"}
      isSubmitting={isSubmitting}
      error={error}
      onClose={onClose}
      onSubmit={(e) => void handleSubmit(e)}
    >
      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
          Subject *
        </label>
        <select
          required
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className={INPUT_CLASS}
          style={inputStyle}
        >
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} — {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
          Day of Week *
        </label>
        <select
          value={dayOfWeek}
          onChange={(e) => setDayOfWeek(e.target.value as DayOfWeek)}
          className={INPUT_CLASS}
          style={inputStyle}
        >
          {WEEKDAYS.map((d) => (
            <option key={d} value={d}>
              {formatDay(d)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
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
          <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
            End Time *
          </label>
          <input
            type="time"
            required
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className={INPUT_CLASS}
            style={inputStyle}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: "var(--mgr-text-secondary)" }}>
          Classroom / Venue
        </label>
        <input
          type="text"
          value={room}
          onChange={(e) => setRoom(e.target.value)}
          placeholder="e.g. Room 302 / Lab 1"
          className={INPUT_CLASS}
          style={inputStyle}
        />
      </div>
    </EntityFormModal>
  );
}
