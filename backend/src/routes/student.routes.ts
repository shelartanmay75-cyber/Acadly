import express, {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import multer from "multer";
import {
  handleGetStudentById,
  handleGetStudentOptions,
  handleImportStudentsCsv,
  handleListStudents,
  handlePreRegisterStudent,
  handleUpdateStudent,
} from "../controllers/student.controller";
import { PERMISSIONS } from "../config/permissions";
import { authenticateRequest } from "../middleware/auth.middleware";
import {
  requirePermission,
  requireStudentRecordAccess,
} from "../middleware/authorize.middleware";

const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_CSV_MIMES = new Set([
  "text/csv",
  "application/csv",
  "application/vnd.ms-excel",
  "text/plain",
]);

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_CSV_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const lowerName = file.originalname.toLowerCase();
    const mime = file.mimetype.toLowerCase();
    const isCsvExt = lowerName.endsWith(".csv");
    const isAllowedMime =
      ALLOWED_CSV_MIMES.has(mime) || mime === "application/octet-stream";

    if (!isCsvExt || !isAllowedMime) {
      cb(new Error("Only .csv files are accepted for student import."));
      return;
    }

    cb(null, true);
  },
});

function handleCsvUploadMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const contentType = (req.headers["content-type"] ?? "").toLowerCase();
  if (!contentType.includes("multipart/form-data")) {
    next();
    return;
  }

  csvUpload.single("file")(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    const message =
      err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE"
        ? "CSV file exceeds the maximum allowed size of 2 MB."
        : err instanceof Error
          ? err.message
          : "Invalid file upload.";

    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_UPLOAD",
        message,
      },
    });
  });
}

const studentRouter = Router();

// All student endpoints require verified authentication.
studentRouter.use(authenticateRequest);

// Scoped student list & onboarding routes (Manager / Super Admin only).
studentRouter.get(
  "/",
  requirePermission(PERMISSIONS.STUDENT_READ_SCOPED),
  handleListStudents
);
studentRouter.get(
  "/options",
  requirePermission(PERMISSIONS.STUDENT_READ_SCOPED),
  handleGetStudentOptions
);
studentRouter.post(
  "/pre-register",
  requirePermission(PERMISSIONS.STUDENT_MANAGE),
  handlePreRegisterStudent
);
studentRouter.post(
  "/import",
  requirePermission(PERMISSIONS.STUDENT_IMPORT),
  express.text({ type: ["text/csv", "application/csv"], limit: "2mb" }),
  handleCsvUploadMiddleware,
  handleImportStudentsCsv
);

// Individual student profile (strict IDOR guard: self-read for students,
// scope-checked for managers, full access for platform Super Admin).
studentRouter.get(
  "/:studentId",
  requireStudentRecordAccess((req) => String(req.params.studentId ?? "")),
  handleGetStudentById
);
studentRouter.patch(
  "/:studentId",
  requirePermission(PERMISSIONS.STUDENT_MANAGE),
  requireStudentRecordAccess((req) => String(req.params.studentId ?? "")),
  handleUpdateStudent
);

export default studentRouter;
