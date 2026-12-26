import type { DayOfWeek } from "@prisma/client";
import { isValidAcademicYear, isValidUuid } from "./student.validator";

export const DAYS_OF_WEEK: readonly DayOfWeek[] = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

const VALID_DAYS: ReadonlySet<DayOfWeek> = new Set(DAYS_OF_WEEK);
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseTimeHHMM(raw: unknown): Date | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match = TIME_HHMM_REGEX.exec(trimmed);
  if (!match) return null;
  return new Date(`1970-01-01T${match[1]}:${match[2]}:00.000Z`);
}

export function formatTimeHHMM(date: Date): string {
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export interface CreateTimetableInput {
  divisionId: string;
  subjectId: string;
  dayOfWeek: DayOfWeek;
  startTime: Date;
  endTime: Date;
  room?: string;
  academicYear: string;
}

export interface UpdateTimetableInput {
  subjectId?: string;
  dayOfWeek?: DayOfWeek;
  startTime?: Date;
  endTime?: Date;
  room?: string | null;
  academicYear?: string;
}

export function validateCreateTimetable(
  body: unknown
): { data?: CreateTimetableInput; errors: string[] } {
  const errors: string[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { errors: ["Request body must be a JSON object."] };
  }

  const r = body as Record<string, unknown>;
  const divisionId = typeof r.divisionId === "string" ? r.divisionId.trim() : "";
  const subjectId = typeof r.subjectId === "string" ? r.subjectId.trim() : "";
  const dayRaw = typeof r.dayOfWeek === "string" ? r.dayOfWeek.trim().toUpperCase() : "";
  const startTime = parseTimeHHMM(r.startTime);
  const endTime = parseTimeHHMM(r.endTime);
  const academicYear = typeof r.academicYear === "string" ? r.academicYear.trim() : "";
  const room =
    typeof r.room === "string" && r.room.trim() ? r.room.trim() : undefined;

  if (!isValidUuid(divisionId)) errors.push("divisionId must be a valid UUID.");
  if (!isValidUuid(subjectId)) errors.push("subjectId must be a valid UUID.");
  if (!VALID_DAYS.has(dayRaw as DayOfWeek)) errors.push("Select a valid day of week.");
  if (!startTime) errors.push("startTime must use 24-hour HH:MM format.");
  if (!endTime) errors.push("endTime must use 24-hour HH:MM format.");
  if (startTime && endTime && endTime.getTime() <= startTime.getTime()) {
    errors.push("End time must be after start time.");
  }
  if (!isValidAcademicYear(academicYear)) {
    errors.push("academicYear must follow a valid format such as 2026-2027.");
  }
  if (room && room.length > 60) {
    errors.push("room must be at most 60 characters.");
  }

  if (errors.length > 0 || !startTime || !endTime) {
    return { errors };
  }

  return {
    errors: [],
    data: {
      divisionId,
      subjectId,
      dayOfWeek: dayRaw as DayOfWeek,
      startTime,
      endTime,
      room,
      academicYear,
    },
  };
}

export function validateUpdateTimetable(
  body: unknown
): { data?: UpdateTimetableInput; errors: string[] } {
  const errors: string[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { errors: ["Request body must be a JSON object."] };
  }

  const r = body as Record<string, unknown>;
  const data: UpdateTimetableInput = {};

  if ("subjectId" in r) {
    const val = typeof r.subjectId === "string" ? r.subjectId.trim() : "";
    if (!isValidUuid(val)) errors.push("subjectId must be a valid UUID.");
    else data.subjectId = val;
  }

  if ("dayOfWeek" in r) {
    const val = typeof r.dayOfWeek === "string" ? r.dayOfWeek.trim().toUpperCase() : "";
    if (!VALID_DAYS.has(val as DayOfWeek)) errors.push("Select a valid day of week.");
    else data.dayOfWeek = val as DayOfWeek;
  }

  if ("startTime" in r) {
    const parsed = parseTimeHHMM(r.startTime);
    if (!parsed) errors.push("startTime must use 24-hour HH:MM format.");
    else data.startTime = parsed;
  }

  if ("endTime" in r) {
    const parsed = parseTimeHHMM(r.endTime);
    if (!parsed) errors.push("endTime must use 24-hour HH:MM format.");
    else data.endTime = parsed;
  }

  if ("room" in r) {
    if (r.room === null || r.room === "") data.room = null;
    else if (typeof r.room === "string" && r.room.trim().length <= 60) {
      data.room = r.room.trim();
    } else {
      errors.push("room must be at most 60 characters.");
    }
  }

  if ("academicYear" in r) {
    const val = typeof r.academicYear === "string" ? r.academicYear.trim() : "";
    if (!isValidAcademicYear(val)) {
      errors.push("academicYear must follow a valid format such as 2026-2027.");
    } else {
      data.academicYear = val;
    }
  }

  if (errors.length > 0) return { errors };
  if (Object.keys(data).length === 0) {
    return { errors: ["Provide at least one timetable field to update."] };
  }

  return { data, errors: [] };
}
