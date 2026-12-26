import type { ExaminationType } from "@prisma/client";
import { isValidUuid } from "./student.validator";
import { formatTimeHHMM, parseTimeHHMM } from "./timetable.validator";

export interface ExaminationTypeOption {
  value: ExaminationType;
  label: string;
  shortLabel: string;
}

/**
 * Backend-driven catalogue of supported examination categories mapped directly
 * to Prisma's `ExaminationType` enum. Served via `GET /api/examinations/options`
 * so the frontend never hardcodes category lists independently of the backend.
 */
export const EXAMINATION_TYPE_OPTIONS: readonly ExaminationTypeOption[] = [
  { value: "CA", label: "Class Assessment (CA)", shortLabel: "CA" },
  { value: "UNIT_TEST", label: "Internal Assessment / Unit Test", shortLabel: "Internal" },
  { value: "PRACTICAL", label: "Practical Examination", shortLabel: "Practical" },
  { value: "VIVA", label: "Viva / Oral Examination", shortLabel: "Viva" },
  { value: "MIDTERM", label: "Mid-Semester Examination", shortLabel: "Mid-Sem" },
  { value: "FINAL", label: "End-Semester Examination", shortLabel: "End-Sem" },
  { value: "SUPPLEMENTARY", label: "Supplementary Examination", shortLabel: "Suppl." },
  { value: "OTHER", label: "Other Assessment", shortLabel: "Other" },
];

const VALID_EXAM_TYPES: ReadonlySet<ExaminationType> = new Set(
  EXAMINATION_TYPE_OPTIONS.map((o) => o.value)
);

const EXAM_TYPE_LABELS: Readonly<Record<ExaminationType, string>> =
  Object.fromEntries(
    EXAMINATION_TYPE_OPTIONS.map((o) => [o.value, o.label])
  ) as Record<ExaminationType, string>;

export type ExaminationComputedStatus = "UPCOMING" | "COMPLETED" | "CANCELLED";
export type ExaminationStatusFilter = ExaminationComputedStatus | "ALL";

const VALID_STATUS_FILTERS: ReadonlySet<ExaminationStatusFilter> = new Set([
  "UPCOMING",
  "COMPLETED",
  "CANCELLED",
  "ALL",
]);

const DATE_YYYYMMDD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export { formatTimeHHMM, parseTimeHHMM };

export function getExamTypeLabel(examType: ExaminationType): string {
  return EXAM_TYPE_LABELS[examType] ?? examType;
}

export function isValidExamType(value: string): value is ExaminationType {
  return VALID_EXAM_TYPES.has(value as ExaminationType);
}

export function isValidStatusFilter(
  value: string
): value is ExaminationStatusFilter {
  return VALID_STATUS_FILTERS.has(value as ExaminationStatusFilter);
}

export function parseDateYYYYMMDD(raw: unknown): Date | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const match = DATE_YYYYMMDD_REGEX.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function formatDateYYYYMMDD(date: Date): string {
  const y = String(date.getUTCFullYear()).padStart(4, "0");
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getStartOfTodayUtc(now: Date = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

export interface CreateExaminationInput {
  title: string;
  examType: ExaminationType;
  divisionId: string;
  subjectId: string;
  examDate: Date;
  startTime: Date;
  endTime?: Date;
  venue?: string;
  instructions?: string;
}

export interface UpdateExaminationInput {
  title?: string;
  examType?: ExaminationType;
  subjectId?: string;
  examDate?: Date;
  startTime?: Date;
  endTime?: Date | null;
  venue?: string | null;
  instructions?: string | null;
}

export function validateCreateExamination(
  body: unknown
): { data?: CreateExaminationInput; errors: string[] } {
  const errors: string[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { errors: ["Request body must be a JSON object."] };
  }

  const r = body as Record<string, unknown>;
  const title = typeof r.title === "string" ? r.title.trim() : "";
  const examTypeRaw =
    typeof r.examType === "string" ? r.examType.trim().toUpperCase() : "";
  const divisionId =
    typeof r.divisionId === "string" ? r.divisionId.trim() : "";
  const subjectId = typeof r.subjectId === "string" ? r.subjectId.trim() : "";
  const examDate = parseDateYYYYMMDD(r.examDate);
  const startTime = parseTimeHHMM(r.startTime);

  const hasEndTime =
    r.endTime !== undefined && r.endTime !== null && r.endTime !== "";
  const endTime = hasEndTime ? parseTimeHHMM(r.endTime) : undefined;

  const venue =
    typeof r.venue === "string" && r.venue.trim() ? r.venue.trim() : undefined;
  const instructions =
    typeof r.instructions === "string" && r.instructions.trim()
      ? r.instructions.trim()
      : undefined;

  if (!title) errors.push("Examination title is required.");
  else if (title.length > 160)
    errors.push("Examination title must be at most 160 characters.");

  if (!isValidExamType(examTypeRaw)) {
    errors.push("Select a valid examination type.");
  }
  if (!isValidUuid(divisionId)) errors.push("divisionId must be a valid UUID.");
  if (!isValidUuid(subjectId)) errors.push("subjectId must be a valid UUID.");
  if (!examDate) errors.push("examDate must use YYYY-MM-DD format.");
  if (!startTime) errors.push("startTime must use 24-hour HH:MM format.");
  if (hasEndTime && !endTime) {
    errors.push("endTime must use 24-hour HH:MM format.");
  }
  if (startTime && endTime && endTime.getTime() <= startTime.getTime()) {
    errors.push("End time must be after start time.");
  }
  if (venue && venue.length > 120) {
    errors.push("Venue must be at most 120 characters.");
  }
  if (instructions && instructions.length > 2000) {
    errors.push("Instructions must be at most 2000 characters.");
  }

  if (errors.length > 0 || !examDate || !startTime || !isValidExamType(examTypeRaw)) {
    return { errors };
  }

  return {
    errors: [],
    data: {
      title,
      examType: examTypeRaw,
      divisionId,
      subjectId,
      examDate,
      startTime,
      endTime: endTime ?? undefined,
      venue,
      instructions,
    },
  };
}

export function validateUpdateExamination(
  body: unknown
): { data?: UpdateExaminationInput; errors: string[] } {
  const errors: string[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { errors: ["Request body must be a JSON object."] };
  }

  const r = body as Record<string, unknown>;
  const data: UpdateExaminationInput = {};

  if ("title" in r) {
    const val = typeof r.title === "string" ? r.title.trim() : "";
    if (!val) errors.push("Examination title cannot be empty.");
    else if (val.length > 160)
      errors.push("Examination title must be at most 160 characters.");
    else data.title = val;
  }

  if ("examType" in r) {
    const val =
      typeof r.examType === "string" ? r.examType.trim().toUpperCase() : "";
    if (!isValidExamType(val)) errors.push("Select a valid examination type.");
    else data.examType = val;
  }

  if ("subjectId" in r) {
    const val = typeof r.subjectId === "string" ? r.subjectId.trim() : "";
    if (!isValidUuid(val)) errors.push("subjectId must be a valid UUID.");
    else data.subjectId = val;
  }

  if ("examDate" in r) {
    const parsed = parseDateYYYYMMDD(r.examDate);
    if (!parsed) errors.push("examDate must use YYYY-MM-DD format.");
    else data.examDate = parsed;
  }

  if ("startTime" in r) {
    const parsed = parseTimeHHMM(r.startTime);
    if (!parsed) errors.push("startTime must use 24-hour HH:MM format.");
    else data.startTime = parsed;
  }

  if ("endTime" in r) {
    if (r.endTime === null || r.endTime === "") {
      data.endTime = null;
    } else {
      const parsed = parseTimeHHMM(r.endTime);
      if (!parsed) errors.push("endTime must use 24-hour HH:MM format.");
      else data.endTime = parsed;
    }
  }

  if ("venue" in r) {
    if (r.venue === null || r.venue === "") data.venue = null;
    else if (typeof r.venue === "string" && r.venue.trim().length <= 120) {
      data.venue = r.venue.trim();
    } else {
      errors.push("Venue must be at most 120 characters.");
    }
  }

  if ("instructions" in r) {
    if (r.instructions === null || r.instructions === "") {
      data.instructions = null;
    } else if (
      typeof r.instructions === "string" &&
      r.instructions.trim().length <= 2000
    ) {
      data.instructions = r.instructions.trim();
    } else {
      errors.push("Instructions must be at most 2000 characters.");
    }
  }

  if (errors.length > 0) return { errors };
  if (Object.keys(data).length === 0) {
    return { errors: ["Provide at least one examination field to update."] };
  }

  return { data, errors: [] };
}
