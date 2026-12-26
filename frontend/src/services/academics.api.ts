import { getAccessToken } from "./auth.service";
import type { ApiResult } from "./api";
import type {
  AcademicsMeta,
  DepartmentDetail,
  DepartmentRecord,
  DivisionDetail,
  DivisionRecord,
  SubjectRecord,
} from "../types/academics";

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  return configured ? configured.replace(/\/+$/, "") : "http://localhost:5000/api";
}

async function apiCall<T>(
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
        ? (payload.error as { code?: unknown; message?: unknown })
        : null;
    return {
      data: null,
      error: {
        code: typeof err?.code === "string" ? err.code : "REQUEST_FAILED",
        message: typeof err?.message === "string" ? err.message : fallbackMessage,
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

const getDataField = <T,>(key: string) => (payload: unknown): T | null =>
  payload &&
  typeof payload === "object" &&
  "data" in payload &&
  payload.data &&
  typeof payload.data === "object" &&
  key in payload.data
    ? ((payload.data as Record<string, unknown>)[key] as T)
    : null;

export const fetchAcademicsMeta = () =>
  apiCall<AcademicsMeta>(
    "/departments/meta",
    { method: "GET" },
    (p) => (p && typeof p === "object" && "data" in p ? (p.data as AcademicsMeta) : null),
    "Unable to load permissions."
  );

export const fetchDepartments = () =>
  apiCall<DepartmentRecord[]>("/departments", { method: "GET" }, getDataField("departments"), "Unable to load departments.");

export const fetchDepartmentDetail = (id: string) =>
  apiCall<DepartmentDetail>(`/departments/${encodeURIComponent(id)}`, { method: "GET" }, getDataField("department"), "Unable to load department details.");

export const createDepartmentApi = (body: Record<string, unknown>) =>
  apiCall<DepartmentRecord>("/departments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, getDataField("department"), "Unable to create department.");

export const updateDepartmentApi = (id: string, body: Record<string, unknown>) =>
  apiCall<DepartmentRecord>(`/departments/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, getDataField("department"), "Unable to update department.");

export const deleteDepartmentApi = (id: string) =>
  apiCall<{ deleted: boolean }>(`/departments/${encodeURIComponent(id)}`, { method: "DELETE" }, getDataField("deleted"), "Unable to delete department.");

export const fetchDivisions = () =>
  apiCall<DivisionRecord[]>("/divisions", { method: "GET" }, getDataField("divisions"), "Unable to load divisions.");

export const fetchDivisionDetail = (id: string) =>
  apiCall<DivisionDetail>(`/divisions/${encodeURIComponent(id)}`, { method: "GET" }, getDataField("division"), "Unable to load division details.");

export const createDivisionApi = (body: Record<string, unknown>) =>
  apiCall<DivisionRecord>("/divisions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, getDataField("division"), "Unable to create division.");

export const updateDivisionApi = (id: string, body: Record<string, unknown>) =>
  apiCall<DivisionRecord>(`/divisions/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, getDataField("division"), "Unable to update division.");

export const deleteDivisionApi = (id: string) =>
  apiCall<{ deleted: boolean }>(`/divisions/${encodeURIComponent(id)}`, { method: "DELETE" }, getDataField("deleted"), "Unable to delete division.");

export const fetchSubjects = () =>
  apiCall<SubjectRecord[]>("/subjects", { method: "GET" }, getDataField("subjects"), "Unable to load subjects.");

export const createSubjectApi = (body: Record<string, unknown>) =>
  apiCall<SubjectRecord>("/subjects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, getDataField("subject"), "Unable to create subject.");

export const updateSubjectApi = (id: string, body: Record<string, unknown>) =>
  apiCall<SubjectRecord>(`/subjects/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, getDataField("subject"), "Unable to update subject.");

export const deleteSubjectApi = (id: string) =>
  apiCall<{ deleted: boolean }>(`/subjects/${encodeURIComponent(id)}`, { method: "DELETE" }, getDataField("deleted"), "Unable to delete subject.");
