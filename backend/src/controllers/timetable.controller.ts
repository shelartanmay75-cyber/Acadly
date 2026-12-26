import type { Request, Response } from "express";
import { DatabaseConnectionError } from "../config/prisma";
import { AuthorizationError } from "../services/authorization.service";
import {
  createTimetableEntry,
  deleteTimetableEntry,
  getTimetableOptions,
  listTimetableEntries,
  TimetableServiceError,
  updateTimetableEntry,
} from "../services/timetable.service";
import { isValidAcademicYear, isValidUuid } from "../validators/student.validator";
import {
  validateCreateTimetable,
  validateUpdateTimetable,
} from "../validators/timetable.validator";

function handleError(res: Response, error: unknown): void {
  if (
    error instanceof TimetableServiceError ||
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
      message: "An unexpected error occurred while processing timetable.",
    },
  });
}

export async function handleGetTimetableOptions(req: Request, res: Response) {
  try {
    const options = await getTimetableOptions(req.auth!);
    res.status(200).json({ success: true, data: options });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleListTimetable(req: Request, res: Response) {
  const divisionId =
    typeof req.query.divisionId === "string" && req.query.divisionId.trim()
      ? req.query.divisionId.trim()
      : undefined;
  const academicYear =
    typeof req.query.academicYear === "string" && req.query.academicYear.trim()
      ? req.query.academicYear.trim()
      : undefined;

  if (divisionId && !isValidUuid(divisionId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "divisionId must be a valid UUID." },
    });
    return;
  }
  if (academicYear && !isValidAcademicYear(academicYear)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid academicYear format." },
    });
    return;
  }

  try {
    const entries = await listTimetableEntries(req.auth!, {
      divisionId,
      academicYear,
    });
    res.status(200).json({ success: true, data: { entries } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleCreateTimetable(req: Request, res: Response) {
  const v = validateCreateTimetable(req.body);
  if (!v.data) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: v.errors[0] ?? "Invalid timetable entry.",
        details: v.errors,
      },
    });
    return;
  }

  try {
    const entry = await createTimetableEntry(req.auth!, v.data);
    res.status(201).json({ success: true, data: { entry } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleUpdateTimetable(req: Request, res: Response) {
  const id = String(req.params.entryId ?? "").trim();
  if (!isValidUuid(id)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "entryId must be a valid UUID." },
    });
    return;
  }

  const v = validateUpdateTimetable(req.body);
  if (!v.data) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: v.errors[0] ?? "Invalid timetable update.",
        details: v.errors,
      },
    });
    return;
  }

  try {
    const entry = await updateTimetableEntry(req.auth!, id, v.data);
    res.status(200).json({ success: true, data: { entry } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleDeleteTimetable(req: Request, res: Response) {
  const id = String(req.params.entryId ?? "").trim();
  if (!isValidUuid(id)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "entryId must be a valid UUID." },
    });
    return;
  }

  try {
    await deleteTimetableEntry(req.auth!, id);
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (error) {
    handleError(res, error);
  }
}
