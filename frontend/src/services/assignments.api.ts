import { getAccessToken } from "./auth.service";
import type { ApiResult } from "./api";
import type {
  AssignmentAttachmentItem,
  AssignmentFormOptions,
  AssignmentRecord,
  AssignmentStatus,
  CreateAssignmentPayload,
  DeadlineUpdateResult,
  SignedAttachmentDownload,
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

export interface AssignmentListPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function fetchAssignments(
  filters?:
    | AssignmentStatus
    | ""
    | {
        status?: AssignmentStatus | "";
        subjectId?: string;
        divisionId?: string;
        search?: string;
        deadlineStatus?: "OVERDUE" | "DUE_SOON" | "UPCOMING" | "";
        sortBy?: "dueDate" | "createdAt" | "title";
        sortOrder?: "asc" | "desc";
        page?: number;
        pageSize?: number;
      }
) {
  const q = new URLSearchParams();
  if (typeof filters === "string") {
    if (filters) q.set("status", filters);
  } else if (filters) {
    if (filters.status) q.set("status", filters.status);
    if (filters.subjectId) q.set("subjectId", filters.subjectId);
    if (filters.divisionId) q.set("divisionId", filters.divisionId);
    if (filters.search) q.set("search", filters.search);
    if (filters.deadlineStatus) q.set("deadlineStatus", filters.deadlineStatus);
    if (filters.sortBy) q.set("sortBy", filters.sortBy);
    if (filters.sortOrder) q.set("sortOrder", filters.sortOrder);
    if (filters.page) q.set("page", String(filters.page));
    if (filters.pageSize) q.set("pageSize", String(filters.pageSize));
  }
  const qs = q.toString();
  return request<AssignmentRecord[]>(
    `/assignments${qs ? `?${qs}` : ""}`,
    { method: "GET" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "assignments" in p.data
        ? (p.data.assignments as AssignmentRecord[])
        : null,
    "Unable to load assignments."
  );
}

export function fetchAssignmentsPaginated(filters: {
  status?: AssignmentStatus | "";
  subjectId?: string;
  divisionId?: string;
  search?: string;
  deadlineStatus?: "OVERDUE" | "DUE_SOON" | "UPCOMING" | "";
  sortBy?: "dueDate" | "createdAt" | "title";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}) {
  const q = new URLSearchParams();
  if (filters.status) q.set("status", filters.status);
  if (filters.subjectId) q.set("subjectId", filters.subjectId);
  if (filters.divisionId) q.set("divisionId", filters.divisionId);
  if (filters.search) q.set("search", filters.search);
  if (filters.deadlineStatus) q.set("deadlineStatus", filters.deadlineStatus);
  if (filters.sortBy) q.set("sortBy", filters.sortBy);
  if (filters.sortOrder) q.set("sortOrder", filters.sortOrder);
  if (filters.page) q.set("page", String(filters.page));
  if (filters.pageSize) q.set("pageSize", String(filters.pageSize));
  const qs = q.toString();
  return request<{
    assignments: AssignmentRecord[];
    pagination: AssignmentListPagination;
  }>(
    `/assignments${qs ? `?${qs}` : ""}`,
    { method: "GET" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "assignments" in p.data
        ? (p.data as {
            assignments: AssignmentRecord[];
            pagination: AssignmentListPagination;
          })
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

export function fetchAssignmentAttachments(assignmentId: string) {
  return request<AssignmentAttachmentItem[]>(
    `/assignments/${encodeURIComponent(assignmentId)}/attachments`,
    { method: "GET" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "attachments" in p.data
        ? (p.data.attachments as AssignmentAttachmentItem[])
        : null,
    "Unable to load attachments."
  );
}

export function getAttachmentDownloadUrlApi(
  assignmentId: string,
  resourceId: string
) {
  return request<SignedAttachmentDownload>(
    `/assignments/${encodeURIComponent(assignmentId)}/attachments/${encodeURIComponent(resourceId)}/download`,
    { method: "GET" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object"
        ? (p.data as SignedAttachmentDownload)
        : null,
    "Unable to generate download link."
  );
}

export function deleteAssignmentAttachmentApi(
  assignmentId: string,
  resourceId: string
) {
  return request<{ deleted: boolean }>(
    `/assignments/${encodeURIComponent(assignmentId)}/attachments/${encodeURIComponent(resourceId)}`,
    { method: "DELETE" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object"
        ? (p.data as { deleted: boolean })
        : null,
    "Unable to remove attachment."
  );
}

/**
 * Uploads an attachment using XMLHttpRequest to report real upload progress.
 */
export async function uploadAssignmentAttachmentApi(
  assignmentId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<ApiResult<AssignmentAttachmentItem>> {
  const token = await getAccessToken();
  if (!token) {
    return {
      data: null,
      error: { code: "MISSING_TOKEN", message: "Authentication required.", status: 401 },
    };
  }

  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `${getApiBaseUrl()}/assignments/${encodeURIComponent(assignmentId)}/attachments`
    );
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Accept", "application/json");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onerror = () => {
      resolve({
        data: null,
        error: {
          code: "NETWORK_ERROR",
          message: "Upload failed due to a network error. Please try again.",
          status: 0,
        },
      });
    };

    xhr.onload = () => {
      let payload: unknown = null;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        payload = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        const item =
          payload &&
          typeof payload === "object" &&
          "data" in payload &&
          payload.data &&
          typeof payload.data === "object" &&
          "attachment" in payload.data
            ? (payload.data.attachment as AssignmentAttachmentItem)
            : null;
        if (!item) {
          resolve({
            data: null,
            error: {
              code: "INVALID_RESPONSE",
              message: "Unexpected response after upload.",
              status: xhr.status,
            },
          });
          return;
        }
        resolve({ data: item, error: null });
        return;
      }

      const err =
        payload &&
        typeof payload === "object" &&
        "error" in payload &&
        payload.error &&
        typeof payload.error === "object"
          ? (payload.error as { code?: unknown; message?: unknown })
          : null;
      resolve({
        data: null,
        error: {
          code: typeof err?.code === "string" ? err.code : "UPLOAD_FAILED",
          message:
            typeof err?.message === "string"
              ? err.message
              : "Failed to upload attachment.",
          status: xhr.status,
        },
      });
    };

    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}
