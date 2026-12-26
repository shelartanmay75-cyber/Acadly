import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { PERMISSIONS } from "../config/permissions";
import {
  handleCreateResource,
  handleDeleteResource,
  handleGetResource,
  handleGetResourceDownloadUrl,
  handleGetResourceOptions,
  handleListResources,
  handleReplaceResourceFile,
  handleUpdateResource,
} from "../controllers/resource.controller";
import { authenticateRequest } from "../middleware/auth.middleware";
import { requirePermission } from "../middleware/authorize.middleware";

const MAX_UPLOAD_BYTES_FALLBACK = 10 * 1024 * 1024;
function resolveMaxFileBytes(): number {
  const raw = Number(process.env.MAX_ATTACHMENT_SIZE_MB ?? "10");
  if (!Number.isFinite(raw) || raw < 1 || raw > 50) {
    return MAX_UPLOAD_BYTES_FALLBACK;
  }
  return Math.round(raw * 1024 * 1024);
}

function resourceUploadMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const maxBytes = resolveMaxFileBytes();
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

const resourceRouter = Router();

resourceRouter.use(authenticateRequest);

resourceRouter.get(
  "/options",
  requirePermission(PERMISSIONS.RESOURCE_MANAGE),
  handleGetResourceOptions
);
resourceRouter.get(
  "/",
  requirePermission(PERMISSIONS.RESOURCE_MANAGE),
  handleListResources
);
resourceRouter.get(
  "/:resourceId",
  requirePermission(PERMISSIONS.RESOURCE_MANAGE),
  handleGetResource
);
resourceRouter.post(
  "/",
  requirePermission(PERMISSIONS.RESOURCE_MANAGE),
  resourceUploadMiddleware,
  handleCreateResource
);
resourceRouter.patch(
  "/:resourceId",
  requirePermission(PERMISSIONS.RESOURCE_MANAGE),
  handleUpdateResource
);
resourceRouter.put(
  "/:resourceId/file",
  requirePermission(PERMISSIONS.RESOURCE_MANAGE),
  resourceUploadMiddleware,
  handleReplaceResourceFile
);
resourceRouter.get(
  "/:resourceId/download",
  requirePermission(PERMISSIONS.RESOURCE_MANAGE),
  handleGetResourceDownloadUrl
);
resourceRouter.delete(
  "/:resourceId",
  requirePermission(PERMISSIONS.RESOURCE_MANAGE),
  handleDeleteResource
);

export default resourceRouter;
