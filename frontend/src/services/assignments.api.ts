import { getAccessToken } from "./auth.service";
import type { ApiResult } from "./api";
import type {
  AssignmentFormOptions,
  AssignmentRecord,
  AssignmentStatus,
  CreateAssignmentPayload,
  DeadlineUpdateResult,
  UpdateAssignmentPayload,
} from "../types/assignment";

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  return configured ? configured.replace(/\/+$/, "") : "http://localhost:5000/api";
}

async function request<T>(
  path: string,
  init: RequestInit,
  extract: (payload: unknown) => T | null,
  fallbackMessage: string
): Promise<ApiResult<T>> {
  const token = await getAccessToken();
  if (!token) {
    return {
      data: null,
      error: { code: "MISSING_TOKEN", message: "Authentication required.", status: 401 },
    };
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Accept", "application/json");

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, { ...init, headers });
  } catch {
    return {
      data: null,
      error: {
        code: "NETWORK_ERROR",
        message: "Unable to reach the Acadly server. Please try again.",
        status: 0,
      },
    };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const err =
      payload && typeof payload === "object" && "error" in payload && payload.error && typeof payload.error === "object"
        ? (payload.error as { code?: unknown; message?: unknown; details?: unknown })
        : null;
    let message = typeof err?.message === "string" ? err.message : fallbackMessage;
    if (Array.isArray(err?.details) && err.details.every((x) => typeof x === "string")) {
      message = err.details.join(" ");
    }
    return {
      data: null,
      error: {
        code: typeof err?.code === "string" ? err.code : "REQUEST_FAILED",
        message,
        status: response.status,
      },
    };
  }

  const data = extract(payload);
  if (data === null) {
    return {
      data: null,
      error: { code: "INVALID_RESPONSE", message: "Unexpected server response.", status: response.status },
    };
  }

  return { data, error: null };
}

export function fetchAssignmentOptions() {
  return request<AssignmentFormOptions>(
    "/assignments/options",
    { method: "GET" },
    (p) => (p && typeof p === "object" && "data" in p ? (p.data as AssignmentFormOptions) : null),
    "Unable to load assignment form options."
  );
}

export function fetchAssignments(status?: AssignmentStatus | "") {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return request<AssignmentRecord[]>(
    `/assignments${qs}`,
    { method: "GET" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "assignments" in p.data
        ? (p.data.assignments as AssignmentRecord[])
        : null,
    "Unable to load assignments."
  );
}

export function createAssignmentApi(payload: CreateAssignmentPayload) {
  return request<AssignmentRecord>(
    "/assignments",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "assignment" in p.data
        ? (p.data.assignment as AssignmentRecord)
        : null,
    "Unable to create assignment."
  );
}

export function publishAssignmentApi(assignmentId: string) {
  return request<AssignmentRecord>(
    `/assignments/${encodeURIComponent(assignmentId)}/publish`,
    { method: "POST" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "assignment" in p.data
        ? (p.data.assignment as AssignmentRecord)
        : null,
    "Unable to publish assignment."
  );
}

export function updateAssignmentApi(
  assignmentId: string,
  payload: UpdateAssignmentPayload
) {
  return request<AssignmentRecord>(
    `/assignments/${encodeURIComponent(assignmentId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "assignment" in p.data
        ? (p.data.assignment as AssignmentRecord)
        : null,
    "Unable to update assignment."
  );
}

export function updateAssignmentDeadlineApi(
  assignmentId: string,
  dueDate: string
) {
  return request<DeadlineUpdateResult>(
    `/assignments/${encodeURIComponent(assignmentId)}/deadline`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dueDate }),
    },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object"
        ? (p.data as DeadlineUpdateResult)
        : null,
    "Unable to update assignment deadline."
  );
}

export function archiveAssignmentApi(assignmentId: string) {
  return request<AssignmentRecord>(
    `/assignments/${encodeURIComponent(assignmentId)}/archive`,
    { method: "POST" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "assignment" in p.data
        ? (p.data.assignment as AssignmentRecord)
        : null,
    "Unable to archive assignment."
  );
}

export function deleteAssignmentApi(assignmentId: string) {
  return request<{ deleted: boolean }>(
    `/assignments/${encodeURIComponent(assignmentId)}`,
    { method: "DELETE" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object"
        ? (p.data as { deleted: boolean })
        : null,
    "Unable to delete assignment."
  );
}
