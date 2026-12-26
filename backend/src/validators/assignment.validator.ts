import type { AssignmentStatus, AssignmentType } from "@prisma/client";
import { isValidUuid } from "./student.validator";

export const VALID_TASK_TYPES: ReadonlySet<AssignmentType> =
  new Set<AssignmentType>([
    "ASSIGNMENT",
    "LAB",
    "HOMEWORK",
    "PROJECT",
    "QUIZ",
    "CA_TASK",
    "OTHER",
  ]);

export const VALID_ASSIGNMENT_STATUSES: ReadonlySet<AssignmentStatus> =
  new Set<AssignmentStatus>(["DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"]);

export interface CreateAssignmentInput {
  title: string;
  description?: string;
  instructions?: string;
  taskType: AssignmentType;
  subjectId: string;
  divisionIds: string[];
  dueDate: Date;
  status: "DRAFT" | "PUBLISHED";
  publishedAt?: Date;
  resourceIds: string[];
}

export interface AssignmentListFilters {
  status?: AssignmentStatus;
  subjectId?: string;
  divisionId?: string;
}

function parseIsoDate(raw: unknown): Date | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const d = new Date(raw.trim());
  return Number.isNaN(d.getTime()) ? null : d;
}

export function validateCreateAssignment(
  body: unknown
): { data?: CreateAssignmentInput; errors: string[] } {
  const errors: string[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { errors: ["Request body must be a JSON object."] };
  }

  const r = body as Record<string, unknown>;

  const title = typeof r.title === "string" ? r.title.trim() : "";
  if (title.length < 3 || title.length > 160) {
    errors.push("Title is required and must be between 3 and 160 characters.");
  }

  let description: string | undefined;
  if (r.description !== undefined && r.description !== null && r.description !== "") {
    if (typeof r.description !== "string" || r.description.trim().length > 3000) {
      errors.push("Description must be at most 3,000 characters.");
    } else {
      description = r.description.trim();
    }
  }

  let instructions: string | undefined;
  if (r.instructions !== undefined && r.instructions !== null && r.instructions !== "") {
    if (typeof r.instructions !== "string" || r.instructions.trim().length > 4000) {
      errors.push("Instructions must be at most 4,000 characters.");
    } else {
      instructions = r.instructions.trim();
    }
  }

  const rawTaskType =
    typeof r.taskType === "string" && r.taskType.trim()
      ? r.taskType.trim().toUpperCase()
      : "ASSIGNMENT";
  if (!VALID_TASK_TYPES.has(rawTaskType as AssignmentType)) {
    errors.push(`Invalid taskType "${rawTaskType}".`);
  }

  const subjectId = typeof r.subjectId === "string" ? r.subjectId.trim() : "";
  if (!isValidUuid(subjectId)) {
    errors.push("subjectId must be a valid UUID.");
  }

  const rawDivIds = Array.isArray(r.divisionIds) ? r.divisionIds : [];
  const divisionIds = Array.from(
    new Set(
      rawDivIds
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );
  if (divisionIds.length === 0) {
    errors.push("Select at least one target division.");
  } else if (divisionIds.some((id) => !isValidUuid(id))) {
    errors.push("All divisionIds must be valid UUIDs.");
  }

  const dueDate = parseIsoDate(r.dueDate);
  if (!dueDate) {
    errors.push("A valid dueDate is required.");
  }

  const rawStatus =
    typeof r.status === "string" && r.status.trim()
      ? r.status.trim().toUpperCase()
      : "DRAFT";
  if (rawStatus !== "DRAFT" && rawStatus !== "PUBLISHED") {
    errors.push('status must be either "DRAFT" or "PUBLISHED".');
  }

  let publishedAt: Date | undefined;
  if (r.publishedAt !== undefined && r.publishedAt !== null && r.publishedAt !== "") {
    const parsedPub = parseIsoDate(r.publishedAt);
    if (!parsedPub) {
      errors.push("publishedAt must be a valid date.");
    } else {
      publishedAt = parsedPub;
    }
  }

  if (dueDate && publishedAt && dueDate.getTime() <= publishedAt.getTime()) {
    errors.push("Due date must be later than the publication date.");
  }

  const rawResourceIds = Array.isArray(r.resourceIds) ? r.resourceIds : [];
  const resourceIds = Array.from(
    new Set(
      rawResourceIds
        .filter((id): id is string => typeof id === "string")
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );
  if (resourceIds.some((id) => !isValidUuid(id))) {
    errors.push("All resourceIds must be valid UUIDs.");
  }

  if (errors.length > 0 || !dueDate) {
    return { errors };
  }

  return {
    errors: [],
    data: {
      title,
      description,
      instructions,
      taskType: rawTaskType as AssignmentType,
      subjectId,
      divisionIds,
      dueDate,
      status: rawStatus as "DRAFT" | "PUBLISHED",
      publishedAt,
      resourceIds,
    },
  };
}

export function validateAssignmentListFilters(
  query: Record<string, unknown>
): { filters?: AssignmentListFilters; errors: string[] } {
  const errors: string[] = [];

  const statusRaw =
    typeof query.status === "string" && query.status.trim()
      ? query.status.trim().toUpperCase()
      : undefined;
  const subjectId =
    typeof query.subjectId === "string" && query.subjectId.trim()
      ? query.subjectId.trim()
      : undefined;
  const divisionId =
    typeof query.divisionId === "string" && query.divisionId.trim()
      ? query.divisionId.trim()
      : undefined;

  if (statusRaw && !VALID_ASSIGNMENT_STATUSES.has(statusRaw as AssignmentStatus)) {
    errors.push(`Invalid status filter "${statusRaw}".`);
  }
  if (subjectId && !isValidUuid(subjectId)) {
    errors.push("subjectId filter must be a valid UUID.");
  }
  if (divisionId && !isValidUuid(divisionId)) {
    errors.push("divisionId filter must be a valid UUID.");
  }

  if (errors.length > 0) {
    return { errors };
  }

  return {
    errors: [],
    filters: {
      status: statusRaw as AssignmentStatus | undefined,
      subjectId,
      divisionId,
    },
  };
}
