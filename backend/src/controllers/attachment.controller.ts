import type { Request, Response } from "express";
import { DatabaseConnectionError } from "../config/prisma";
import {
  AttachmentServiceError,
  deleteAssignmentAttachment,
  FileValidationError,
  getAssignmentAttachmentSignedUrl,
  listAssignmentAttachments,
  uploadAssignmentAttachment,
} from "../services/attachment.service";
import { AuthorizationError } from "../services/authorization.service";
import { isValidUuid } from "../validators/student.validator";

function handleAttachmentError(res: Response, error: unknown): void {
  if (
    error instanceof AttachmentServiceError ||
    error instanceof FileValidationError ||
    error instanceof AuthorizationError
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
      message: "An unexpected error occurred while processing attachment.",
    },
  });
}

export async function handleListAttachments(req: Request, res: Response) {
  const assignmentId = String(req.params.assignmentId ?? "").trim();
  if (!isValidUuid(assignmentId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "assignmentId must be a valid UUID." },
    });
    return;
  }

  try {
    const attachments = await listAssignmentAttachments(req.auth!, assignmentId);
    res.status(200).json({ success: true, data: { attachments } });
  } catch (error) {
    handleAttachmentError(res, error);
  }
}

export async function handleUploadAttachment(req: Request, res: Response) {
  const assignmentId = String(req.params.assignmentId ?? "").trim();
  if (!isValidUuid(assignmentId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "assignmentId must be a valid UUID." },
    });
    return;
  }

  if (!req.file) {
    res.status(400).json({
      success: false,
      error: {
        code: "FILE_REQUIRED",
        message: 'Attach a file using multipart form-data under field "file".',
      },
    });
    return;
  }

  try {
    const attachment = await uploadAssignmentAttachment(
      req.auth!,
      assignmentId,
      req.file
    );
    res.status(201).json({ success: true, data: { attachment } });
  } catch (error) {
    handleAttachmentError(res, error);
  }
}

export async function handleGetAttachmentDownloadUrl(
  req: Request,
  res: Response
) {
  const assignmentId = String(req.params.assignmentId ?? "").trim();
  const resourceId = String(req.params.resourceId ?? "").trim();

  if (!isValidUuid(assignmentId) || !isValidUuid(resourceId)) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "assignmentId and resourceId must be valid UUIDs.",
      },
    });
    return;
  }

  try {
    const signed = await getAssignmentAttachmentSignedUrl(
      req.auth!,
      assignmentId,
      resourceId
    );
    res.status(200).json({ success: true, data: signed });
  } catch (error) {
    handleAttachmentError(res, error);
  }
}

export async function handleDeleteAttachment(req: Request, res: Response) {
  const assignmentId = String(req.params.assignmentId ?? "").trim();
  const resourceId = String(req.params.resourceId ?? "").trim();

  if (!isValidUuid(assignmentId) || !isValidUuid(resourceId)) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "assignmentId and resourceId must be valid UUIDs.",
      },
    });
    return;
  }

  try {
    await deleteAssignmentAttachment(req.auth!, assignmentId, resourceId);
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (error) {
    handleAttachmentError(res, error);
  }
}
