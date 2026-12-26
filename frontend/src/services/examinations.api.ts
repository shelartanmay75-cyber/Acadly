import { getAccessToken } from "./auth.service";
import type { ApiResult } from "./api";
import type {
  CreateExaminationPayload,
  ExaminationItem,
  ExaminationOptions,
  ExaminationStatusFilter,
  ExaminationType,
  UpdateExaminationPayload,
} from "../types/examination";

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
      error: { code: "NETWORK_ERROR", message: "Unable to reach the Acadly server.", status: 0 },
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

function extractExamination(p: unknown): ExaminationItem | null {
  return p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "examination" in p.data
    ? (p.data.examination as ExaminationItem)
    : null;
}

export const fetchExaminationOptions = () =>
  request<ExaminationOptions>(
    "/examinations/options",
    { method: "GET" },
    (p) => (p && typeof p === "object" && "data" in p ? (p.data as ExaminationOptions) : null),
    "Unable to load examination configuration."
  );

export interface ExaminationPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function fetchExaminations(filters: {
  divisionId?: string;
  subjectId?: string;
  examType?: ExaminationType | "";
  status?: ExaminationStatusFilter;
  fromDate?: string;
  toDate?: string;
  search?: string;
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}) {
  const q = new URLSearchParams();
  if (filters.divisionId) q.set("divisionId", filters.divisionId);
  if (filters.subjectId) q.set("subjectId", filters.subjectId);
  if (filters.examType) q.set("examType", filters.examType);
  if (filters.status) q.set("status", filters.status);
  if (filters.fromDate) q.set("fromDate", filters.fromDate);
  if (filters.toDate) q.set("toDate", filters.toDate);
  if (filters.search) q.set("search", filters.search);
  if (filters.sortOrder) q.set("sortOrder", filters.sortOrder);
  if (filters.page) q.set("page", String(filters.page));
  if (filters.pageSize) q.set("pageSize", String(filters.pageSize));
  const query = q.toString();

  return request<ExaminationItem[]>(
    `/examinations${query ? `?${query}` : ""}`,
    { method: "GET" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "examinations" in p.data
        ? (p.data.examinations as ExaminationItem[])
        : null,
    "Unable to load examinations."
  );
}

export function fetchExaminationsPaginated(filters: {
  divisionId?: string;
  subjectId?: string;
  examType?: ExaminationType | "";
  status?: ExaminationStatusFilter;
  fromDate?: string;
  toDate?: string;
  search?: string;
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}) {
  const q = new URLSearchParams();
  if (filters.divisionId) q.set("divisionId", filters.divisionId);
  if (filters.subjectId) q.set("subjectId", filters.subjectId);
  if (filters.examType) q.set("examType", filters.examType);
  if (filters.status) q.set("status", filters.status);
  if (filters.fromDate) q.set("fromDate", filters.fromDate);
  if (filters.toDate) q.set("toDate", filters.toDate);
  if (filters.search) q.set("search", filters.search);
  if (filters.sortOrder) q.set("sortOrder", filters.sortOrder);
  if (filters.page) q.set("page", String(filters.page));
  if (filters.pageSize) q.set("pageSize", String(filters.pageSize));
  const query = q.toString();

  return request<{
    examinations: ExaminationItem[];
    pagination: ExaminationPagination;
  }>(
    `/examinations${query ? `?${query}` : ""}`,
    { method: "GET" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "examinations" in p.data
        ? (p.data as {
            examinations: ExaminationItem[];
            pagination: ExaminationPagination;
          })
        : null,
    "Unable to load examinations."
  );
}

export const createExaminationApi = (payload: CreateExaminationPayload) =>
  request<ExaminationItem>(
    "/examinations",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    extractExamination,
    "Unable to schedule examination."
  );

export const updateExaminationApi = (
  examId: string,
  payload: UpdateExaminationPayload
) =>
  request<ExaminationItem>(
    `/examinations/${encodeURIComponent(examId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    extractExamination,
    "Unable to update examination."
  );

export const cancelExaminationApi = (examId: string) =>
  request<ExaminationItem>(
    `/examinations/${encodeURIComponent(examId)}/cancel`,
    { method: "POST" },
    extractExamination,
    "Unable to cancel examination."
  );

export const restoreExaminationApi = (examId: string) =>
  request<ExaminationItem>(
    `/examinations/${encodeURIComponent(examId)}/restore`,
    { method: "POST" },
    extractExamination,
    "Unable to restore examination."
  );

export const deleteExaminationApi = (examId: string) =>
  request<{ deleted: boolean }>(
    `/examinations/${encodeURIComponent(examId)}`,
    { method: "DELETE" },
    (p) => (p && typeof p === "object" && "data" in p ? (p.data as { deleted: boolean }) : null),
    "Unable to delete examination."
  );
