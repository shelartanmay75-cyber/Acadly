import { isValidAcademicYear, isValidUuid } from "./student.validator";

export interface CreateDepartmentInput {
  institutionId: string;
  name: string;
  code: string;
  description?: string;
}

export interface UpdateDepartmentInput {
  name?: string;
  code?: string;
  description?: string | null;
  isActive?: boolean;
}

export interface CreateDivisionInput {
  institutionId: string;
  departmentId: string;
  name: string;
  academicYear: string;
  yearOfStudy?: number;
  semester?: number;
  batchLabel?: string;
}

export interface UpdateDivisionInput {
  name?: string;
  academicYear?: string;
  yearOfStudy?: number | null;
  semester?: number | null;
  batchLabel?: string | null;
  isActive?: boolean;
}

export interface CreateSubjectInput {
  institutionId: string;
  departmentId: string;
  name: string;
  code: string;
  academicYear: string;
  yearOfStudy?: number;
  semester?: number;
  credits?: number;
  description?: string;
}

export interface UpdateSubjectInput {
  name?: string;
  code?: string;
  academicYear?: string;
  yearOfStudy?: number | null;
  semester?: number | null;
  credits?: number | null;
  description?: string | null;
  isActive?: boolean;
}

function asObject(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  return body as Record<string, unknown>;
}

function parseOptionalInt(
  raw: unknown,
  label: string,
  min: number,
  max: number
): { value?: number | null; error?: string } {
  if (raw === undefined) return {};
  if (raw === null || raw === "") return { value: null };
  const num = Number(raw);
  if (!Number.isInteger(num) || num < min || num > max) {
    return { error: `${label} must be an integer between ${min} and ${max}.` };
  }
  return { value: num };
}

function parseOptionalCredits(
  raw: unknown
): { value?: number | null; error?: string } {
  if (raw === undefined) return {};
  if (raw === null || raw === "") return { value: null };
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 30) {
    return { error: "credits must be a number between 0 and 30." };
  }
  return { value: Math.round(num * 10) / 10 };
}

export function validateCreateDepartment(
  body: unknown
): { data?: CreateDepartmentInput; errors: string[] } {
  const r = asObject(body);
  if (!r) return { errors: ["Request body must be a JSON object."] };

  const errors: string[] = [];
  const institutionId = typeof r.institutionId === "string" ? r.institutionId.trim() : "";
  const name = typeof r.name === "string" ? r.name.trim() : "";
  const code = typeof r.code === "string" ? r.code.trim().toUpperCase() : "";
  const description =
    typeof r.description === "string" && r.description.trim()
      ? r.description.trim()
      : undefined;

  if (!isValidUuid(institutionId)) errors.push("institutionId must be a valid UUID.");
  if (name.length < 2 || name.length > 100) errors.push("name must be 2–100 characters.");
  if (code.length < 1 || code.length > 20) errors.push("code must be 1–20 characters.");
  if (description && description.length > 500) errors.push("description must be at most 500 characters.");

  return errors.length > 0
    ? { errors }
    : { data: { institutionId, name, code, description }, errors: [] };
}

export function validateUpdateDepartment(
  body: unknown
): { data?: UpdateDepartmentInput; errors: string[] } {
  const r = asObject(body);
  if (!r) return { errors: ["Request body must be a JSON object."] };

  const errors: string[] = [];
  const data: UpdateDepartmentInput = {};

  if ("name" in r) {
    const val = typeof r.name === "string" ? r.name.trim() : "";
    if (val.length < 2 || val.length > 100) errors.push("name must be 2–100 characters.");
    else data.name = val;
  }
  if ("code" in r) {
    const val = typeof r.code === "string" ? r.code.trim().toUpperCase() : "";
    if (val.length < 1 || val.length > 20) errors.push("code must be 1–20 characters.");
    else data.code = val;
  }
  if ("description" in r) {
    if (r.description === null || r.description === "") data.description = null;
    else if (typeof r.description === "string" && r.description.trim().length <= 500)
      data.description = r.description.trim();
    else errors.push("description must be at most 500 characters.");
  }
  if ("isActive" in r) {
    if (typeof r.isActive !== "boolean") errors.push("isActive must be a boolean.");
    else data.isActive = r.isActive;
  }

  if (errors.length > 0) return { errors };
  if (Object.keys(data).length === 0) return { errors: ["Provide at least one field to update."] };
  return { data, errors: [] };
}

export function validateCreateDivision(
  body: unknown
): { data?: CreateDivisionInput; errors: string[] } {
  const r = asObject(body);
  if (!r) return { errors: ["Request body must be a JSON object."] };

  const errors: string[] = [];
  const institutionId = typeof r.institutionId === "string" ? r.institutionId.trim() : "";
  const departmentId = typeof r.departmentId === "string" ? r.departmentId.trim() : "";
  const name = typeof r.name === "string" ? r.name.trim() : "";
  const academicYear = typeof r.academicYear === "string" ? r.academicYear.trim() : "";
  const batchLabel =
    typeof r.batchLabel === "string" && r.batchLabel.trim()
      ? r.batchLabel.trim()
      : undefined;

  if (!isValidUuid(institutionId)) errors.push("institutionId must be a valid UUID.");
  if (!isValidUuid(departmentId)) errors.push("departmentId must be a valid UUID.");
  if (name.length < 1 || name.length > 40) errors.push("name must be 1–40 characters.");
  if (!isValidAcademicYear(academicYear)) errors.push("academicYear must follow a valid format such as 2026-2027.");
  if (batchLabel && batchLabel.length > 40) errors.push("batchLabel must be at most 40 characters.");

  const yearOfStudy = parseOptionalInt(r.yearOfStudy, "yearOfStudy", 1, 8);
  const semester = parseOptionalInt(r.semester, "semester", 1, 16);
  if (yearOfStudy.error) errors.push(yearOfStudy.error);
  if (semester.error) errors.push(semester.error);

  return errors.length > 0
    ? { errors }
    : {
        data: {
          institutionId,
          departmentId,
          name,
          academicYear,
          yearOfStudy: yearOfStudy.value ?? undefined,
          semester: semester.value ?? undefined,
          batchLabel,
        },
        errors: [],
      };
}

export function validateUpdateDivision(
  body: unknown
): { data?: UpdateDivisionInput; errors: string[] } {
  const r = asObject(body);
  if (!r) return { errors: ["Request body must be a JSON object."] };

  const errors: string[] = [];
  const data: UpdateDivisionInput = {};

  if ("name" in r) {
    const val = typeof r.name === "string" ? r.name.trim() : "";
    if (val.length < 1 || val.length > 40) errors.push("name must be 1–40 characters.");
    else data.name = val;
  }
  if ("academicYear" in r) {
    const val = typeof r.academicYear === "string" ? r.academicYear.trim() : "";
    if (!isValidAcademicYear(val)) errors.push("academicYear must follow a valid format such as 2026-2027.");
    else data.academicYear = val;
  }
  if ("yearOfStudy" in r) {
    const parsed = parseOptionalInt(r.yearOfStudy, "yearOfStudy", 1, 8);
    if (parsed.error) errors.push(parsed.error);
    else data.yearOfStudy = parsed.value;
  }
  if ("semester" in r) {
    const parsed = parseOptionalInt(r.semester, "semester", 1, 16);
    if (parsed.error) errors.push(parsed.error);
    else data.semester = parsed.value;
  }
  if ("batchLabel" in r) {
    if (r.batchLabel === null || r.batchLabel === "") data.batchLabel = null;
    else if (typeof r.batchLabel === "string" && r.batchLabel.trim().length <= 40)
      data.batchLabel = r.batchLabel.trim();
    else errors.push("batchLabel must be at most 40 characters.");
  }
  if ("isActive" in r) {
    if (typeof r.isActive !== "boolean") errors.push("isActive must be a boolean.");
    else data.isActive = r.isActive;
  }

  if (errors.length > 0) return { errors };
  if (Object.keys(data).length === 0) return { errors: ["Provide at least one field to update."] };
  return { data, errors: [] };
}

export function validateCreateSubject(
  body: unknown
): { data?: CreateSubjectInput; errors: string[] } {
  const r = asObject(body);
  if (!r) return { errors: ["Request body must be a JSON object."] };

  const errors: string[] = [];
  const institutionId = typeof r.institutionId === "string" ? r.institutionId.trim() : "";
  const departmentId = typeof r.departmentId === "string" ? r.departmentId.trim() : "";
  const name = typeof r.name === "string" ? r.name.trim() : "";
  const code = typeof r.code === "string" ? r.code.trim().toUpperCase() : "";
  const academicYear = typeof r.academicYear === "string" ? r.academicYear.trim() : "";
  const description =
    typeof r.description === "string" && r.description.trim()
      ? r.description.trim()
      : undefined;

  if (!isValidUuid(institutionId)) errors.push("institutionId must be a valid UUID.");
  if (!isValidUuid(departmentId)) errors.push("departmentId must be a valid UUID.");
  if (name.length < 2 || name.length > 120) errors.push("name must be 2–120 characters.");
  if (code.length < 1 || code.length > 30) errors.push("code must be 1–30 characters.");
  if (!isValidAcademicYear(academicYear)) errors.push("academicYear must follow a valid format such as 2026-2027.");
  if (description && description.length > 500) errors.push("description must be at most 500 characters.");

  const yearOfStudy = parseOptionalInt(r.yearOfStudy, "yearOfStudy", 1, 8);
  const semester = parseOptionalInt(r.semester, "semester", 1, 16);
  const credits = parseOptionalCredits(r.credits);
  if (yearOfStudy.error) errors.push(yearOfStudy.error);
  if (semester.error) errors.push(semester.error);
  if (credits.error) errors.push(credits.error);

  return errors.length > 0
    ? { errors }
    : {
        data: {
          institutionId,
          departmentId,
          name,
          code,
          academicYear,
          yearOfStudy: yearOfStudy.value ?? undefined,
          semester: semester.value ?? undefined,
          credits: credits.value ?? undefined,
          description,
        },
        errors: [],
      };
}

export function validateUpdateSubject(
  body: unknown
): { data?: UpdateSubjectInput; errors: string[] } {
  const r = asObject(body);
  if (!r) return { errors: ["Request body must be a JSON object."] };

  const errors: string[] = [];
  const data: UpdateSubjectInput = {};

  if ("name" in r) {
    const val = typeof r.name === "string" ? r.name.trim() : "";
    if (val.length < 2 || val.length > 120) errors.push("name must be 2–120 characters.");
    else data.name = val;
  }
  if ("code" in r) {
    const val = typeof r.code === "string" ? r.code.trim().toUpperCase() : "";
    if (val.length < 1 || val.length > 30) errors.push("code must be 1–30 characters.");
    else data.code = val;
  }
  if ("academicYear" in r) {
    const val = typeof r.academicYear === "string" ? r.academicYear.trim() : "";
    if (!isValidAcademicYear(val)) errors.push("academicYear must follow a valid format such as 2026-2027.");
    else data.academicYear = val;
  }
  if ("yearOfStudy" in r) {
    const parsed = parseOptionalInt(r.yearOfStudy, "yearOfStudy", 1, 8);
    if (parsed.error) errors.push(parsed.error);
    else data.yearOfStudy = parsed.value;
  }
  if ("semester" in r) {
    const parsed = parseOptionalInt(r.semester, "semester", 1, 16);
    if (parsed.error) errors.push(parsed.error);
    else data.semester = parsed.value;
  }
  if ("credits" in r) {
    const parsed = parseOptionalCredits(r.credits);
    if (parsed.error) errors.push(parsed.error);
    else data.credits = parsed.value;
  }
  if ("description" in r) {
    if (r.description === null || r.description === "") data.description = null;
    else if (typeof r.description === "string" && r.description.trim().length <= 500)
      data.description = r.description.trim();
    else errors.push("description must be at most 500 characters.");
  }
  if ("isActive" in r) {
    if (typeof r.isActive !== "boolean") errors.push("isActive must be a boolean.");
    else data.isActive = r.isActive;
  }

  if (errors.length > 0) return { errors };
  if (Object.keys(data).length === 0) return { errors: ["Provide at least one field to update."] };
  return { data, errors: [] };
}
