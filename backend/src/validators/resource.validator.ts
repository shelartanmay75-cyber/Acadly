import type { ResourceType, ResourceVisibility } from "@prisma/client";
import { isValidUuid } from "./student.validator";

export interface ResourceTypeOption {
  value: ResourceType;
  label: string;
}

export const RESOURCE_TYPE_OPTIONS: readonly ResourceTypeOption[] = [
  { value: "PDF", label: "PDF Document" },
  { value: "DOCUMENT", label: "Document / Notes" },
  { value: "SLIDES", label: "Presentation / Slides" },
  { value: "SPREADSHEET", label: "Spreadsheet" },
  { value: "IMAGE", label: "Image / Diagram" },
  { value: "VIDEO", label: "Video Reference" },
  { value: "LINK", label: "External Link" },
  { value: "OTHER", label: "Other Material" },
];

export const RESOURCE_VISIBILITY_OPTIONS: readonly {
  value: ResourceVisibility;
  label: string;
}[] = [
  { value: "DIVISION", label: "Selected Divisions" },
  { value: "DEPARTMENT", label: "Entire Department" },
  { value: "INSTITUTION", label: "Entire Institution" },
  { value: "PRIVATE", label: "Private (Managers only)" },
];

const VALID_TYPES: ReadonlySet<ResourceType> = new Set(
  RESOURCE_TYPE_OPTIONS.map((o) => o.value)
);
const VALID_VISIBILITIES: ReadonlySet<ResourceVisibility> = new Set(
  RESOURCE_VISIBILITY_OPTIONS.map((o) => o.value)
);

export function isValidResourceType(value: string): value is ResourceType {
  return VALID_TYPES.has(value as ResourceType);
}

export function isValidResourceVisibility(
  value: string
): value is ResourceVisibility {
  return VALID_VISIBILITIES.has(value as ResourceVisibility);
}

export function parseDivisionIds(raw: unknown): string[] | null {
  if (raw === undefined || raw === null || raw === "") return [];
  if (Array.isArray(raw)) {
    const cleaned = raw
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
    if (cleaned.some((id) => !isValidUuid(id))) return null;
    return Array.from(new Set(cleaned));
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        return parseDivisionIds(parsed);
      } catch {
        return null;
      }
    }
    const parts = trimmed
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.some((id) => !isValidUuid(id))) return null;
    return Array.from(new Set(parts));
  }
  return null;
}

export interface CreateResourceInput {
  title: string;
  description?: string;
  subjectId: string;
  resourceType?: ResourceType;
  visibility: ResourceVisibility;
  divisionIds: string[];
}

export interface UpdateResourceInput {
  title?: string;
  description?: string | null;
  subjectId?: string;
  resourceType?: ResourceType;
  visibility?: ResourceVisibility;
  divisionIds?: string[];
}

export function validateCreateResource(
  body: unknown
): { data?: CreateResourceInput; errors: string[] } {
  const errors: string[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { errors: ["Request body must be a JSON object or form data."] };
  }

  const r = body as Record<string, unknown>;
  const title = typeof r.title === "string" ? r.title.trim() : "";
  const description =
    typeof r.description === "string" && r.description.trim()
      ? r.description.trim()
      : undefined;
  const subjectId = typeof r.subjectId === "string" ? r.subjectId.trim() : "";
  const typeRaw =
    typeof r.resourceType === "string" ? r.resourceType.trim().toUpperCase() : "";
  const visibilityRaw =
    typeof r.visibility === "string" && r.visibility.trim()
      ? r.visibility.trim().toUpperCase()
      : "DIVISION";
  const divisionIds = parseDivisionIds(r.divisionIds);

  if (!title) errors.push("Resource title is required.");
  else if (title.length > 160)
    errors.push("Resource title must be at most 160 characters.");

  if (description && description.length > 2000) {
    errors.push("Description must be at most 2000 characters.");
  }

  if (!isValidUuid(subjectId)) errors.push("subjectId must be a valid UUID.");

  let resourceType: ResourceType | undefined;
  if (typeRaw) {
    if (!isValidResourceType(typeRaw)) {
      errors.push("Select a valid resource category.");
    } else {
      resourceType = typeRaw;
    }
  }

  if (!isValidResourceVisibility(visibilityRaw)) {
    errors.push("Select a valid visibility scope.");
  }

  if (divisionIds === null) {
    errors.push("divisionIds must contain valid UUIDs.");
  } else if (visibilityRaw === "DIVISION" && divisionIds.length === 0) {
    errors.push("Select at least one target division for division-scoped resources.");
  }

  if (
    errors.length > 0 ||
    divisionIds === null ||
    !isValidResourceVisibility(visibilityRaw)
  ) {
    return { errors };
  }

  return {
    errors: [],
    data: {
      title,
      description,
      subjectId,
      resourceType,
      visibility: visibilityRaw,
      divisionIds: visibilityRaw === "DIVISION" ? divisionIds : [],
    },
  };
}

export function validateUpdateResource(
  body: unknown
): { data?: UpdateResourceInput; errors: string[] } {
  const errors: string[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { errors: ["Request body must be a JSON object."] };
  }

  const r = body as Record<string, unknown>;
  const data: UpdateResourceInput = {};

  if ("title" in r) {
    const val = typeof r.title === "string" ? r.title.trim() : "";
    if (!val) errors.push("Resource title cannot be empty.");
    else if (val.length > 160)
      errors.push("Resource title must be at most 160 characters.");
    else data.title = val;
  }

  if ("description" in r) {
    if (r.description === null || r.description === "") {
      data.description = null;
    } else if (
      typeof r.description === "string" &&
      r.description.trim().length <= 2000
    ) {
      data.description = r.description.trim();
    } else {
      errors.push("Description must be at most 2000 characters.");
    }
  }

  if ("subjectId" in r) {
    const val = typeof r.subjectId === "string" ? r.subjectId.trim() : "";
    if (!isValidUuid(val)) errors.push("subjectId must be a valid UUID.");
    else data.subjectId = val;
  }

  if ("resourceType" in r) {
    const val =
      typeof r.resourceType === "string" ? r.resourceType.trim().toUpperCase() : "";
    if (!isValidResourceType(val)) {
      errors.push("Select a valid resource category.");
    } else {
      data.resourceType = val;
    }
  }

  if ("visibility" in r) {
    const val =
      typeof r.visibility === "string" ? r.visibility.trim().toUpperCase() : "";
    if (!isValidResourceVisibility(val)) {
      errors.push("Select a valid visibility scope.");
    } else {
      data.visibility = val;
    }
  }

  if ("divisionIds" in r) {
    const parsed = parseDivisionIds(r.divisionIds);
    if (parsed === null) {
      errors.push("divisionIds must contain valid UUIDs.");
    } else {
      data.divisionIds = parsed;
    }
  }

  if (errors.length > 0) return { errors };
  if (Object.keys(data).length === 0) {
    return { errors: ["Provide at least one resource field to update."] };
  }

  return { data, errors: [] };
}
