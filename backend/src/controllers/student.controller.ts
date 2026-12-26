import type { Request, Response } from "express";
import { DatabaseConnectionError } from "../config/prisma";
import {
  getStudentProfileById,
  getStudentScopeOptions,
  importStudentsFromCsv,
  listStudentsInScope,
  preRegisterStudent,
  StudentServiceError,
  updateStudentRecord,
} from "../services/student.service";
import {
  isValidUuid,
  validatePreRegisterPayload,
  validateStudentListFilters,
  validateUpdateStudentPayload,
} from "../validators/student.validator";

function handleStudentError(res: Response, error: unknown): void {
  if (error instanceof StudentServiceError) {
    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    });
    return;
  }

  if (error instanceof DatabaseConnectionError) {
    res.status(503).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
      },
    });
    return;
  }

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred while processing student records.",
    },
  });
}

export async function handlePreRegisterStudent(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    res.status(401).json({
      success: false,
      error: { code: "MISSING_TOKEN", message: "Authentication required." },
    });
    return;
  }

  const validation = validatePreRegisterPayload(req.body);
  if (!validation.data) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Student registration data is invalid.",
        details: validation.errors,
      },
    });
    return;
  }

  try {
    const student = await preRegisterStudent(req.auth, validation.data);
    res.status(201).json({
      success: true,
      data: { student },
    });
  } catch (error) {
    handleStudentError(res, error);
  }
}

export async function handleImportStudentsCsv(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    res.status(401).json({
      success: false,
      error: { code: "MISSING_TOKEN", message: "Authentication required." },
    });
    return;
  }

  let rawCsv: string | null = null;
  if (req.file && req.file.buffer) {
    rawCsv = req.file.buffer.toString("utf8");
  } else if (typeof req.body === "string") {
    rawCsv = req.body;
  }

  if (!rawCsv) {
    res.status(400).json({
      success: false,
      error: {
        code: "CSV_FILE_REQUIRED",
        message:
          'Provide a CSV file as multipart form-data under field "file", or send raw CSV with Content-Type: text/csv.',
      },
    });
    return;
  }

  const institutionIdRaw =
    typeof req.query.institutionId === "string"
      ? req.query.institutionId.trim()
      : typeof req.body?.institutionId === "string"
        ? req.body.institutionId.trim()
        : undefined;

  if (institutionIdRaw && !isValidUuid(institutionIdRaw)) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "institutionId must be a valid UUID.",
      },
    });
    return;
  }

  const dryRun =
    String(req.query.dryRun ?? "").toLowerCase() === "true";

  try {
    const result = await importStudentsFromCsv(req.auth, rawCsv, {
      defaultInstitutionId: institutionIdRaw || undefined,
      dryRun,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    handleStudentError(res, error);
  }
}

export async function handleListStudents(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    res.status(401).json({
      success: false,
      error: { code: "MISSING_TOKEN", message: "Authentication required." },
    });
    return;
  }

  const validation = validateStudentListFilters(
    req.query as Record<string, unknown>
  );
  if (!validation.filters) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid student list filters.",
        details: validation.errors,
      },
    });
    return;
  }

  try {
    const result = await listStudentsInScope(req.auth, validation.filters);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    handleStudentError(res, error);
  }
}

export async function handleGetStudentOptions(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    res.status(401).json({
      success: false,
      error: { code: "MISSING_TOKEN", message: "Authentication required." },
    });
    return;
  }

  try {
    const options = await getStudentScopeOptions(req.auth);
    res.status(200).json({
      success: true,
      data: options,
    });
  } catch (error) {
    handleStudentError(res, error);
  }
}

export async function handleUpdateStudent(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    res.status(401).json({
      success: false,
      error: { code: "MISSING_TOKEN", message: "Authentication required." },
    });
    return;
  }

  const studentId = String(req.params.studentId ?? "").trim();
  if (!isValidUuid(studentId)) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "studentId must be a valid UUID.",
      },
    });
    return;
  }

  const validation = validateUpdateStudentPayload(req.body);
  if (!validation.data) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Student update data is invalid.",
        details: validation.errors,
      },
    });
    return;
  }

  try {
    const student = await updateStudentRecord(
      req.auth,
      studentId,
      validation.data
    );
    res.status(200).json({
      success: true,
      data: { student },
    });
  } catch (error) {
    handleStudentError(res, error);
  }
}

export async function handleGetStudentById(
  req: Request,
  res: Response
): Promise<void> {
  const studentId = String(req.params.studentId ?? "").trim();
  if (!isValidUuid(studentId)) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "studentId must be a valid UUID.",
      },
    });
    return;
  }

  try {
    const student = await getStudentProfileById(studentId);
    if (!student) {
      res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Student record not found.",
        },
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: { student },
    });
  } catch (error) {
    handleStudentError(res, error);
  }
}
