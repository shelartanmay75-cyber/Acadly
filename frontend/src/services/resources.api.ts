import { getAccessToken } from "./auth.service";
import type { ApiResult } from "./api";
import type {
  ResourceItem,
  ResourceListResponse,
  ResourceOptions,
  ResourceType,
  ResourceVisibility,
  UpdateResourcePayload,
} from "../types/resource";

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

async function uploadWithProgress(
  method: "POST" | "PUT",
  path: string,
  formData: FormData,
  fallbackMessage: string,
  onProgress?: (percent: number) => void
): Promise<ApiResult<ResourceItem>> {
  const token = await getAccessToken();
  if (!token) {
    return {
      data: null,
      error: { code: "MISSING_TOKEN", message: "Authentication required.", status: 401 },
    };
  }

  return new Promise<ApiResult<ResourceItem>>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${getApiBaseUrl()}${path}`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Accept", "application/json");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onerror = () => {
      resolve({
        data: null,
        error: { code: "NETWORK_ERROR", message: "Unable to reach the Acadly server.", status: 0 },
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
        const resource =
          payload && typeof payload === "object" && "data" in payload && payload.data && typeof payload.data === "object" && "resource" in payload.data
            ? (payload.data.resource as ResourceItem)
            : null;
        if (!resource) {
          resolve({
            data: null,
            error: { code: "INVALID_RESPONSE", message: "Unexpected server response.", status: xhr.status },
          });
          return;
        }
        resolve({ data: resource, error: null });
        return;
      }

      const err =
        payload && typeof payload === "object" && "error" in payload && payload.error && typeof payload.error === "object"
          ? (payload.error as { code?: unknown; message?: unknown })
          : null;
      resolve({
        data: null,
        error: {
          code: typeof err?.code === "string" ? err.code : "UPLOAD_FAILED",
          message: typeof err?.message === "string" ? err.message : fallbackMessage,
          status: xhr.status,
        },
      });
    };

    xhr.send(formData);
  });
}

export const fetchResourceOptions = () =>
  request<ResourceOptions>(
    "/resources/options",
    { method: "GET" },
    (p) => (p && typeof p === "object" && "data" in p ? (p.data as ResourceOptions) : null),
    "Unable to load resource options."
  );

export function fetchResources(filters: {
  subjectId?: string;
  divisionId?: string;
  category?: ResourceType | "";
  visibility?: ResourceVisibility | "";
  search?: string;
  sortBy?: "createdAt" | "title";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}) {
  const q = new URLSearchParams();
  if (filters.subjectId) q.set("subjectId", filters.subjectId);
  if (filters.divisionId) q.set("divisionId", filters.divisionId);
  if (filters.category) q.set("category", filters.category);
  if (filters.visibility) q.set("visibility", filters.visibility);
  if (filters.search) q.set("search", filters.search);
  if (filters.sortBy) q.set("sortBy", filters.sortBy);
  if (filters.sortOrder) q.set("sortOrder", filters.sortOrder);
  if (filters.page) q.set("page", String(filters.page));
  if (filters.pageSize) q.set("pageSize", String(filters.pageSize));
  const query = q.toString();

  return request<ResourceListResponse>(
    `/resources${query ? `?${query}` : ""}`,
    { method: "GET" },
    (p) => (p && typeof p === "object" && "data" in p ? (p.data as ResourceListResponse) : null),
    "Unable to load resources."
  );
}

export function createResourceApi(
  fields: {
    title: string;
    description?: string;
    subjectId: string;
    resourceType?: ResourceType;
    visibility: ResourceVisibility;
    divisionIds: string[];
    file: File;
  },
  onProgress?: (percent: number) => void
) {
  const formData = new FormData();
  formData.append("title", fields.title);
  if (fields.description) formData.append("description", fields.description);
  formData.append("subjectId", fields.subjectId);
  if (fields.resourceType) formData.append("resourceType", fields.resourceType);
  formData.append("visibility", fields.visibility);
  formData.append("divisionIds", JSON.stringify(fields.divisionIds));
  formData.append("file", fields.file);

  return uploadWithProgress(
    "POST",
    "/resources",
    formData,
    "Unable to upload resource.",
    onProgress
  );
}

export const updateResourceMetadataApi = (
  resourceId: string,
  payload: UpdateResourcePayload
) =>
  request<ResourceItem>(
    `/resources/${encodeURIComponent(resourceId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    (p) =>
      p && typeof p === "object" && "data" in p && p.data && typeof p.data === "object" && "resource" in p.data
        ? (p.data.resource as ResourceItem)
        : null,
    "Unable to update resource metadata."
  );

export function replaceResourceFileApi(
  resourceId: string,
  file: File,
  onProgress?: (percent: number) => void
) {
  const formData = new FormData();
  formData.append("file", file);

  return uploadWithProgress(
    "PUT",
    `/resources/${encodeURIComponent(resourceId)}/file`,
    formData,
    "Unable to replace resource file.",
    onProgress
  );
}

export const getResourceDownloadUrlApi = (resourceId: string) =>
  request<{
    url: string;
    fileName: string;
    mimeType: string;
    expiresInSeconds: number;
  }>(
    `/resources/${encodeURIComponent(resourceId)}/download`,
    { method: "GET" },
    (p) =>
      p && typeof p === "object" && "data" in p
        ? (p.data as {
            url: string;
            fileName: string;
            mimeType: string;
            expiresInSeconds: number;
          })
        : null,
    "Unable to generate download link."
  );

export const deleteResourceApi = (resourceId: string) =>
  request<{ deleted: boolean; storageCleaned: boolean }>(
    `/resources/${encodeURIComponent(resourceId)}`,
    { method: "DELETE" },
    (p) =>
      p && typeof p === "object" && "data" in p
        ? (p.data as { deleted: boolean; storageCleaned: boolean })
        : null,
    "Unable to delete resource."
  );
