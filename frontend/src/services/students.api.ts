import { getAccessToken } from "./auth.service";
import type { ApiResult } from "./api";
import type {
  PreRegisterStudentPayload,
  StudentImportResult,
  StudentListQuery,
  StudentListResponse,
  StudentRecord,
  StudentScopeOptions,
  UpdateStudentPayload,
} from "../types/student";

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return "http://localhost:5000/api";
}

interface ParsedError {
  code?: unknown;
  message?: unknown;
  details?: unknown;
}

async function requestJson<T>(
  path: string,
  init: RequestInit,
  extract: (payload: unknown) => T | null,
  fallbackMessage: string
): Promise<ApiResult<T>> {
  const token = await getAccessToken();
  if (!token) {
    return {
      data: null,
      error: {
        code: "MISSING_TOKEN",
        message: "No active authentication token is available.",
        status: 401,
      },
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
    const parsedError =
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      payload.error &&
      typeof payload.error === "object"
        ? (payload.error as ParsedError)
        : null;

    let message =
      typeof parsedError?.message === "string"
        ? parsedError.message
        : fallbackMessage;

    if (
      Array.isArray(parsedError?.details) &&
      parsedError.details.every((item) => typeof item === "string")
    ) {
      message = `${message} ${parsedError.details.join(" ")}`;
    }

    return {
      data: null,
      error: {
        code:
          typeof parsedError?.code === "string"
            ? parsedError.code
            : "REQUEST_FAILED",
        message,
        status: response.status,
      },
    };
  }

  const data = extract(payload);
  if (data === null) {
    return {
      data: null,
      error: {
        code: "INVALID_RESPONSE",
        message: "Received an unexpected response from the server.",
        status: response.status,
      },
    };
  }

  return { data, error: null };
}

export function fetchStudents(
  query: StudentListQuery
): Promise<ApiResult<StudentListResponse>> {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set("search", query.search.trim());
  if (query.departmentId) params.set("departmentId", query.departmentId);
  if (query.divisionId) params.set("divisionId", query.divisionId);
  if (query.academicYear) params.set("academicYear", query.academicYear);
  if (query.status) params.set("status", query.status);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  if (query.sortOrder) params.set("sortOrder", query.sortOrder);
  if (query.page) params.set("page", String(query.page));
  if (query.pageSize) params.set("pageSize", String(query.pageSize));

  const qs = params.toString();
  return requestJson<StudentListResponse>(
    `/students${qs ? `?${qs}` : ""}`,
    { method: "GET" },
    (payload) =>
      payload &&
      typeof payload === "object" &&
      "data" in payload &&
      payload.data &&
      typeof payload.data === "object"
        ? (payload.data as StudentListResponse)
        : null,
    "Unable to load students."
  );
}

export function fetchStudentScopeOptions(): Promise<
  ApiResult<StudentScopeOptions>
> {
  return requestJson<StudentScopeOptions>(
    "/students/options",
    { method: "GET" },
    (payload) =>
      payload &&
      typeof payload === "object" &&
      "data" in payload &&
      payload.data &&
      typeof payload.data === "object"
        ? (payload.data as StudentScopeOptions)
        : null,
    "Unable to load authorised department and division options."
  );
}

export function fetchStudentById(
  studentId: string
): Promise<ApiResult<StudentRecord>> {
  return requestJson<StudentRecord>(
    `/students/${encodeURIComponent(studentId)}`,
    { method: "GET" },
    (payload) =>
      payload &&
      typeof payload === "object" &&
      "data" in payload &&
      payload.data &&
      typeof payload.data === "object" &&
      "student" in payload.data
        ? (payload.data.student as StudentRecord)
        : null,
    "Unable to load student details."
  );
}

export function preRegisterStudentApi(
  input: PreRegisterStudentPayload
): Promise<ApiResult<{ studentId: string }>> {
  return requestJson<{ studentId: string }>(
    "/students/pre-register",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    (payload) =>
      payload &&
      typeof payload === "object" &&
      "data" in payload &&
      payload.data &&
      typeof payload.data === "object" &&
      "student" in payload.data
        ? (payload.data.student as { studentId: string })
        : null,
    "Unable to pre-register student."
  );
}

export function importStudentsCsvApi(
  file: File,
  options: { institutionId?: string; dryRun?: boolean } = {}
): Promise<ApiResult<StudentImportResult>> {
  const form = new FormData();
  form.append("file", file);

  const params = new URLSearchParams();
  if (options.institutionId) params.set("institutionId", options.institutionId);
  if (options.dryRun) params.set("dryRun", "true");
  const qs = params.toString();

  return requestJson<StudentImportResult>(
    `/students/import${qs ? `?${qs}` : ""}`,
    {
      method: "POST",
      body: form,
    },
    (payload) =>
      payload &&
      typeof payload === "object" &&
      "data" in payload &&
      payload.data &&
      typeof payload.data === "object"
        ? (payload.data as StudentImportResult)
        : null,
    "Unable to import CSV file."
  );
}

export function updateStudentApi(
  studentId: string,
  input: UpdateStudentPayload
): Promise<ApiResult<StudentRecord>> {
  return requestJson<StudentRecord>(
    `/students/${encodeURIComponent(studentId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    (payload) =>
      payload &&
      typeof payload === "object" &&
      "data" in payload &&
      payload.data &&
      typeof payload.data === "object" &&
      "student" in payload.data
        ? (payload.data.student as StudentRecord)
        : null,
    "Unable to update student record."
  );
}
