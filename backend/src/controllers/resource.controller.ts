import type { Request, Response } from "express";
import { DatabaseConnectionError } from "../config/prisma";
import { AuthorizationError } from "../services/authorization.service";
import {
  createResource,
  deleteResource,
  FileValidationError,
  getResourceById,
  getResourceDownloadUrl,
  getResourceOptions,
  listResources,
  replaceResourceFile,
  ResourceServiceError,
  updateResourceMetadata,
} from "../services/resource.service";
import {
  isValidResourceType,
  isValidResourceVisibility,
  validateCreateResource,
  validateUpdateResource,
} from "../validators/resource.validator";
import { isValidUuid } from "../validators/student.validator";

function handleError(res: Response, error: unknown): void {
  if (
    error instanceof ResourceServiceError ||
    error instanceof AuthorizationError ||
    error instanceof FileValidationError
  ) {
    res.status(error.statusCode).json({
      success: false,
      error: { code: error.code, message: error.message },
    });
    return;
  }
  if (error instanceof DatabaseConnectionError) {
    res.status(503).json({
      success: false,
      error: { code: error.code, message: error.message },
    });
    return;
  }
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred while processing resources.",
    },
  });
}

export async function handleGetResourceOptions(req: Request, res: Response) {
  try {
    const options = await getResourceOptions(req.auth!);
    res.status(200).json({ success: true, data: options });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleListResources(req: Request, res: Response) {
  const subjectId =
    typeof req.query.subjectId === "string" && req.query.subjectId.trim()
      ? req.query.subjectId.trim()
      : undefined;
  const divisionId =
    typeof req.query.divisionId === "string" && req.query.divisionId.trim()
      ? req.query.divisionId.trim()
      : undefined;
  const categoryRaw =
    typeof req.query.category === "string" && req.query.category.trim()
      ? req.query.category.trim().toUpperCase()
      : undefined;
  const visibilityRaw =
    typeof req.query.visibility === "string" && req.query.visibility.trim()
      ? req.query.visibility.trim().toUpperCase()
      : undefined;
  const search =
    typeof req.query.search === "string" && req.query.search.trim()
      ? req.query.search.trim()
      : undefined;

  const pageRaw =
    typeof req.query.page === "string" && req.query.page.trim()
      ? Number(req.query.page)
      : 1;
  const pageSizeRaw =
    typeof req.query.pageSize === "string" && req.query.pageSize.trim()
      ? Number(req.query.pageSize)
      : 15;
  const sortByRaw =
    typeof req.query.sortBy === "string" && req.query.sortBy.trim()
      ? req.query.sortBy.trim()
      : undefined;
  const sortOrderRaw =
    typeof req.query.sortOrder === "string" && req.query.sortOrder.trim()
      ? req.query.sortOrder.trim().toLowerCase()
      : undefined;

  if (!Number.isInteger(pageRaw) || pageRaw < 1) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "page must be a positive integer." },
    });
    return;
  }
  if (!Number.isInteger(pageSizeRaw) || pageSizeRaw < 1 || pageSizeRaw > 50) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "pageSize must be between 1 and 50." },
    });
    return;
  }
  if (sortByRaw && sortByRaw !== "createdAt" && sortByRaw !== "title") {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: 'sortBy must be "createdAt" or "title".' },
    });
    return;
  }
  if (sortOrderRaw && sortOrderRaw !== "asc" && sortOrderRaw !== "desc") {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: 'sortOrder must be "asc" or "desc".' },
    });
    return;
  }
  const page = pageRaw;
  const pageSize = pageSizeRaw;

  if (subjectId && !isValidUuid(subjectId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "subjectId must be a valid UUID." },
    });
    return;
  }
  if (divisionId && !isValidUuid(divisionId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "divisionId must be a valid UUID." },
    });
    return;
  }
  if (categoryRaw && !isValidResourceType(categoryRaw)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid resource category filter." },
    });
    return;
  }
  if (visibilityRaw && !isValidResourceVisibility(visibilityRaw)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid visibility filter." },
    });
    return;
  }

  try {
    const result = await listResources(req.auth!, {
      subjectId,
      divisionId,
      resourceType:
        categoryRaw && isValidResourceType(categoryRaw) ? categoryRaw : undefined,
      visibility:
        visibilityRaw && isValidResourceVisibility(visibilityRaw)
          ? visibilityRaw
          : undefined,
      search,
      sortBy: sortByRaw as "createdAt" | "title" | undefined,
      sortOrder: sortOrderRaw as "asc" | "desc" | undefined,
      page,
      pageSize,
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleGetResource(req: Request, res: Response) {
  const resourceId = String(req.params.resourceId ?? "").trim();
  if (!isValidUuid(resourceId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "resourceId must be a valid UUID." },
    });
    return;
  }

  try {
    const resource = await getResourceById(req.auth!, resourceId);
    res.status(200).json({ success: true, data: { resource } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleCreateResource(req: Request, res: Response) {
  const file = req.file;
  if (!file) {
    res.status(400).json({
      success: false,
      error: { code: "FILE_REQUIRED", message: "Please attach a file to upload." },
    });
    return;
  }

  const v = validateCreateResource(req.body);
  if (!v.data) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: v.errors[0] ?? "Invalid resource details.",
        details: v.errors,
      },
    });
    return;
  }

  try {
    const resource = await createResource(req.auth!, v.data, file);
    res.status(201).json({ success: true, data: { resource } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleUpdateResource(req: Request, res: Response) {
  const resourceId = String(req.params.resourceId ?? "").trim();
  if (!isValidUuid(resourceId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "resourceId must be a valid UUID." },
    });
    return;
  }

  const v = validateUpdateResource(req.body);
  if (!v.data) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: v.errors[0] ?? "Invalid resource update.",
        details: v.errors,
      },
    });
    return;
  }

  try {
    const resource = await updateResourceMetadata(req.auth!, resourceId, v.data);
    res.status(200).json({ success: true, data: { resource } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleReplaceResourceFile(req: Request, res: Response) {
  const resourceId = String(req.params.resourceId ?? "").trim();
  if (!isValidUuid(resourceId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "resourceId must be a valid UUID." },
    });
    return;
  }

  const file = req.file;
  if (!file) {
    res.status(400).json({
      success: false,
      error: { code: "FILE_REQUIRED", message: "Please select a replacement file." },
    });
    return;
  }

  try {
    const resource = await replaceResourceFile(req.auth!, resourceId, file);
    res.status(200).json({ success: true, data: { resource } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleGetResourceDownloadUrl(req: Request, res: Response) {
  const resourceId = String(req.params.resourceId ?? "").trim();
  if (!isValidUuid(resourceId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "resourceId must be a valid UUID." },
    });
    return;
  }

  try {
    const download = await getResourceDownloadUrl(req.auth!, resourceId);
    res.status(200).json({ success: true, data: download });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleDeleteResource(req: Request, res: Response) {
  const resourceId = String(req.params.resourceId ?? "").trim();
  if (!isValidUuid(resourceId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "resourceId must be a valid UUID." },
    });
    return;
  }

  try {
    const result = await deleteResource(req.auth!, resourceId);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    handleError(res, error);
  }
}
