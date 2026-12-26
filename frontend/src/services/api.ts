import { getAccessToken } from "./auth.service";
import type { ManagerDashboardData } from "../types/dashboard";

export interface BackendUserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  accountStatus: "PENDING" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
}

export interface ApiErrorInfo {
  code: string;
  message: string;
  status: number;
}

export interface ApiResult<T> {
  data: T | null;
  error: ApiErrorInfo | null;
}

function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return "http://localhost:5000/api";
}

async function authorizedGet<T>(
  path: string,
  extract: (payload: unknown) => T | null,
  explicitAccessToken?: string,
  fallbackErrorMessage = "Unable to complete request."
): Promise<ApiResult<T>> {
  const token = explicitAccessToken ?? (await getAccessToken());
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

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });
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
        ? (payload.error as { code?: unknown; message?: unknown })
        : null;

    return {
      data: null,
      error: {
        code:
          typeof parsedError?.code === "string"
            ? parsedError.code
            : "REQUEST_FAILED",
        message:
          typeof parsedError?.message === "string"
            ? parsedError.message
            : fallbackErrorMessage,
        status: response.status,
      },
    };
  }

  const data = extract(payload);
  if (!data) {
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

/**
 * Verifies the current Supabase session with the Acadly backend (`GET /api/auth/me`).
 * The backend independently verifies the Bearer token and returns the
 * server-authoritative user record.
 */
export async function fetchAuthenticatedUser(
  explicitAccessToken?: string
): Promise<ApiResult<BackendUserProfile>> {
  return authorizedGet<BackendUserProfile>(
    "/auth/me",
    (payload) =>
      payload &&
      typeof payload === "object" &&
      "data" in payload &&
      payload.data &&
      typeof payload.data === "object" &&
      "user" in payload.data
        ? (payload.data.user as BackendUserProfile)
        : null,
    explicitAccessToken,
    "Unable to verify your session with the server."
  );
}

/**
 * Fetches live scoped Manager Dashboard metrics, upcoming/overdue deadlines,
 * and recent announcements (`GET /api/dashboard/manager`).
 */
export async function fetchManagerDashboard(): Promise<
  ApiResult<ManagerDashboardData>
> {
  return authorizedGet<ManagerDashboardData>(
    "/dashboard/manager",
    (payload) =>
      payload &&
      typeof payload === "object" &&
      "data" in payload &&
      payload.data &&
      typeof payload.data === "object"
        ? (payload.data as ManagerDashboardData)
        : null,
    undefined,
    "Unable to load dashboard data."
  );
}
