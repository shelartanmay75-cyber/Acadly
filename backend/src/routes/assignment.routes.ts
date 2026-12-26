import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { PERMISSIONS } from "../config/permissions";
import {
  handleArchiveAssignment,
  handleCreateAssignment,
  handleDeleteAssignment,
  handleGetAssignmentOptions,
  handleListAssignments,
  handlePublishAssignment,
  handleUpdateAssignment,
  handleUpdateAssignmentDeadline,
} from "../controllers/assignment.controller";
import {
  handleDeleteAttachment,
  handleGetAttachmentDownloadUrl,
  handleListAttachments,
  handleUploadAttachment,
} from "../controllers/attachment.controller";
import { authenticateRequest } from "../middleware/auth.middleware";
import { requirePermission } from "../middleware/authorize.middleware";

const MAX_UPLOAD_BYTES_FALLBACK = 10 * 1024 * 1024;
function resolveMaxAttachmentBytes(): number {
  const raw = Number(process.env.MAX_ATTACHMENT_SIZE_MB ?? "10");
  if (!Number.isFinite(raw) || raw < 1 || raw > 50) {
    return MAX_UPLOAD_BYTES_FALLBACK;
  }
  return Math.round(raw * 1024 * 1024);
}

function attachmentUploadMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const maxBytes = resolveMaxAttachmentBytes();
  const uploader = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
  });

  uploader.single("file")(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    const isTooLarge =
      err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE";
    const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    res.status(isTooLarge ? 413 : 400).json({
      success: false,
      error: {
        code: isTooLarge ? "FILE_TOO_LARGE" : "INVALID_UPLOAD",
        message: isTooLarge
          ? `File exceeds the maximum allowed size of ${limitMb} MB.`
          : err instanceof Error
            ? err.message
            : "Invalid file upload.",
      },
    });
  });
}

const assignmentRouter = Router();

assignmentRouter.use(authenticateRequest);

assignmentRouter.get(
  "/options",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleGetAssignmentOptions
);
assignmentRouter.get(
  "/",
  requirePermission(PERMISSIONS.ASSIGNMENT_READ),
  handleListAssignments
);
assignmentRouter.post(
  "/",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleCreateAssignment
);
assignmentRouter.post(
  "/:assignmentId/publish",
  requirePermission(PERMISSIONS.ASSIGNMENT_PUBLISH),
  handlePublishAssignment
);
assignmentRouter.patch(
  "/:assignmentId",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleUpdateAssignment
);
assignmentRouter.patch(
  "/:assignmentId/deadline",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleUpdateAssignmentDeadline
);
assignmentRouter.post(
  "/:assignmentId/archive",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleArchiveAssignment
);
assignmentRouter.delete(
  "/:assignmentId",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleDeleteAssignment
);

// Assignment attachment routes (private Supabase Storage + signed URLs).
assignmentRouter.get(
  "/:assignmentId/attachments",
  requirePermission(PERMISSIONS.ASSIGNMENT_READ),
  handleListAttachments
);
assignmentRouter.post(
  "/:assignmentId/attachments",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  attachmentUploadMiddleware,
  handleUploadAttachment
);
assignmentRouter.get(
  "/:assignmentId/attachments/:resourceId/download",
  requirePermission(PERMISSIONS.ASSIGNMENT_READ),
  handleGetAttachmentDownloadUrl
);
assignmentRouter.delete(
  "/:assignmentId/attachments/:resourceId",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleDeleteAttachment
);

export default assignmentRouter;
