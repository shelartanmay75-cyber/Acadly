import type { StudentStatus } from "@prisma/client";
import type { PreRegisterStudentInput } from "../types/student.types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const ACADEMIC_YEAR_REGEX = /^\d{4}(?:-\d{2}|\-\d{4})?$/;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  const normalized = normalizeEmail(value);
  return normalized.length > 0 && normalized.length <= 254 && EMAIL_REGEX.test(normalized);
}

export function isValidAcademicYear(value: string): boolean {
  const trimmed = value.trim();
  if (!ACADEMIC_YEAR_REGEX.test(trimmed)) {
    return false;
  }
  const startYear = Number(trimmed.slice(0, 4));
  return startYear >= 1990 && startYear <= 2100;
}

export function parseRegistrationStatus(
  raw: string | undefined
): { value?: "PENDING" | "INACTIVE"; error?: string } {
  if (!raw || raw.trim().length === 0) {
    return { value: "PENDING" };
  }

  const normalized = raw.trim().toUpperCase();
  if (normalized === "PENDING" || normalized === "INACTIVE") {
    return { value: normalized };
  }

  return {
    error: `Invalid registration_status "${raw}". Allowed values for pre-registration: PENDING, INACTIVE.`,
  };
}

export function parseAdmissionYear(
  raw: unknown
): { value?: number; error?: string } {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return {};
  }

  const text = String(raw).trim();
  if (!/^\d{4}$/.test(text)) {
    return { error: `Invalid admission_year "${text}". Expected a 4-digit year.` };
  }

  const year = Number(text);
  if (year < 1990 || year > 2100) {
    return {
      error: `Invalid admission_year "${text}". Expected a year between 1990 and 2100.`,
    };
  }

  return { value: year };
}

export function validatePreRegisterPayload(
  body: unknown
): { data?: PreRegisterStudentInput; errors: string[] } {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { errors: ["Request body must be a JSON object."] };
  }

  const record = body as Record<string, unknown>;

  const fullName =
    typeof record.fullName === "string" ? record.fullName.trim() : "";
  const email =
    typeof record.email === "string" ? normalizeEmail(record.email) : "";
  const rollNumber =
    typeof record.rollNumber === "string" ? record.rollNumber.trim() : "";
  const institutionId =
    typeof record.institutionId === "string" ? record.institutionId.trim() : "";
  const departmentId =
    typeof record.departmentId === "string" ? record.departmentId.trim() : "";
  const divisionId =
    typeof record.divisionId === "string" ? record.divisionId.trim() : "";
  const academicYear =
    typeof record.academicYear === "string" ? record.academicYear.trim() : "";
  const enrollmentNumber =
    typeof record.enrollmentNumber === "string" &&
    record.enrollmentNumber.trim().length > 0
      ? record.enrollmentNumber.trim()
      : undefined;

  if (fullName.length < 2 || fullName.length > 120) {
    errors.push("fullName must be between 2 and 120 characters.");
  }

  if (!isValidEmail(email)) {
    errors.push("email must be a valid email address.");
  }

  if (rollNumber.length < 1 || rollNumber.length > 40) {
    errors.push("rollNumber is required and must be at most 40 characters.");
  }

  if (!isValidUuid(institutionId)) {
    errors.push("institutionId must be a valid UUID.");
  }

  if (!isValidUuid(departmentId)) {
    errors.push("departmentId must be a valid UUID.");
  }

  if (!isValidUuid(divisionId)) {
    errors.push("divisionId must be a valid UUID.");
  }

  if (!isValidAcademicYear(academicYear)) {
    errors.push("academicYear must follow a valid format such as 2026-2027.");
  }

  if (enrollmentNumber && enrollmentNumber.length > 60) {
    errors.push("enrollmentNumber must be at most 60 characters.");
  }

  const parsedAdmissionYear = parseAdmissionYear(record.admissionYear);
  if (parsedAdmissionYear.error) {
    errors.push(parsedAdmissionYear.error);
  }

  const rawStatus =
    typeof record.status === "string" ? record.status : undefined;
  const parsedStatus = parseRegistrationStatus(rawStatus);
  if (parsedStatus.error) {
    errors.push(parsedStatus.error);
  }

  if (errors.length > 0) {
    return { errors };
  }

  return {
    errors: [],
    data: {
      fullName,
      email,
      rollNumber,
      institutionId,
      departmentId,
      divisionId,
      academicYear,
      enrollmentNumber,
      admissionYear: parsedAdmissionYear.value,
      status: parsedStatus.value,
    },
  };
}

export function validateStudentListFilters(query: Record<string, unknown>): {
  filters?: {
    institutionId?: string;
    departmentId?: string;
    divisionId?: string;
    academicYear?: string;
    status?: StudentStatus;
  };
  errors: string[];
} {
  const errors: string[] = [];
  const validStatuses: ReadonlySet<string> = new Set([
    "PENDING",
    "ACTIVE",
    "INACTIVE",
    "GRADUATED",
    "TRANSFERRED",
    "SUSPENDED",
  ]);

  const institutionId =
    typeof query.institutionId === "string" && query.institutionId.trim()
      ? query.institutionId.trim()
      : undefined;
  const departmentId =
    typeof query.departmentId === "string" && query.departmentId.trim()
      ? query.departmentId.trim()
      : undefined;
  const divisionId =
    typeof query.divisionId === "string" && query.divisionId.trim()
      ? query.divisionId.trim()
      : undefined;
  const academicYear =
    typeof query.academicYear === "string" && query.academicYear.trim()
      ? query.academicYear.trim()
      : undefined;
  const statusRaw =
    typeof query.status === "string" && query.status.trim()
      ? query.status.trim().toUpperCase()
      : undefined;

  if (institutionId && !isValidUuid(institutionId)) {
    errors.push("institutionId filter must be a valid UUID.");
  }
  if (departmentId && !isValidUuid(departmentId)) {
    errors.push("departmentId filter must be a valid UUID.");
  }
  if (divisionId && !isValidUuid(divisionId)) {
    errors.push("divisionId filter must be a valid UUID.");
  }
  if (academicYear && !isValidAcademicYear(academicYear)) {
    errors.push("academicYear filter must follow a valid format such as 2026-2027.");
  }
  if (statusRaw && !validStatuses.has(statusRaw)) {
    errors.push(`Invalid status filter "${statusRaw}".`);
  }

  if (errors.length > 0) {
    return { errors };
  }

  return {
    errors: [],
    filters: {
      institutionId,
      departmentId,
      divisionId,
      academicYear,
      status: statusRaw as StudentStatus | undefined,
    },
  };
}
