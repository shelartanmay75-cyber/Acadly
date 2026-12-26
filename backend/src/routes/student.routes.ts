import express, {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import multer from "multer";
import {
  handleImportStudentsCsv,
  handleListStudents,
  handlePreRegisterStudent,
} from "../controllers/student.controller";
import { authenticateRequest } from "../middleware/auth.middleware";
import { requireManagerAuthority } from "../middleware/managerScope.middleware";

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
    const isCsvExt = lowerName.endsWith(".csv");
    const isCsvMime = ALLOWED_CSV_MIMES.has(file.mimetype.toLowerCase());

    if (!isCsvExt && !isCsvMime) {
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

// All student onboarding endpoints require verified authentication AND active
// Manager / Super Admin authority. Students are always denied.
studentRouter.use(authenticateRequest, requireManagerAuthority);

studentRouter.get("/", handleListStudents);
studentRouter.post("/pre-register", handlePreRegisterStudent);
studentRouter.post(
  "/import",
  express.text({ type: ["text/csv", "application/csv"], limit: "2mb" }),
  handleCsvUploadMiddleware,
  handleImportStudentsCsv
);

export default studentRouter;
