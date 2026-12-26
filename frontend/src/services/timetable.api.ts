import { getAccessToken } from "./auth.service";
import type { ApiResult } from "./api";
import type { DayOfWeek, TimetableEntry, TimetableOptions } from "../types/timetable";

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

export const fetchTimetableOptions = () =>
  request<TimetableOptions>(
    "/timetable/options",
    { method: "GET" },
    (p) => (p && typeof p === "object" && "data" in p ? (p.data as TimetableOptions) : null),
    "Unable to load timetable options."
  );

export function fetchTimetableEntries(divisionId: string, academicYear?: string) {
  const params = new URLSearchParams({ divisionId });
  if (academicYear) params.set("academicYear", academicYear);
  return request<TimetableEntry[]>(
    `/timetable?${params.toString()}`,
    { method: "GET" },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "entries" in p.data
        ? (p.data.entries as TimetableEntry[])
        : null,
    "Unable to load timetable."
  );
}

export const createTimetableEntryApi = (body: {
  divisionId: string;
  subjectId: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  room?: string;
  academicYear: string;
}) =>
  request<TimetableEntry>(
    "/timetable",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "entry" in p.data
        ? (p.data.entry as TimetableEntry)
        : null,
    "Unable to add timetable entry."
  );

export const updateTimetableEntryApi = (
  entryId: string,
  body: {
    subjectId?: string;
    dayOfWeek?: DayOfWeek;
    startTime?: string;
    endTime?: string;
    room?: string | null;
  }
) =>
  request<TimetableEntry>(
    `/timetable/${encodeURIComponent(entryId)}`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "entry" in p.data
        ? (p.data.entry as TimetableEntry)
        : null,
    "Unable to update timetable entry."
  );

export const deleteTimetableEntryApi = (entryId: string) =>
  request<{ deleted: boolean }>(
    `/timetable/${encodeURIComponent(entryId)}`,
    { method: "DELETE" },
    (p) => (p && typeof p === "object" && "data" in p ? (p.data as { deleted: boolean }) : null),
    "Unable to delete timetable entry."
  );
