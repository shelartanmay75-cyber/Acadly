import type { Request, Response } from "express";
import { DatabaseConnectionError } from "../config/prisma";
import { AuthorizationError } from "../services/authorization.service";
import {
  cancelExamination,
  createExamination,
  deleteExamination,
  ExaminationServiceError,
  getExaminationById,
  getExaminationOptions,
  listExaminationsPaginated,
  restoreExamination,
  updateExamination,
} from "../services/examination.service";
import {
  isValidExamType,
  isValidStatusFilter,
  parseDateYYYYMMDD,
  validateCreateExamination,
  validateUpdateExamination,
} from "../validators/examination.validator";
import { isValidUuid } from "../validators/student.validator";

function handleError(res: Response, error: unknown): void {
  if (
    error instanceof ExaminationServiceError ||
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
      message: "An unexpected error occurred while processing examinations.",
    },
  });
}

export async function handleGetExaminationOptions(req: Request, res: Response) {
  try {
    const options = await getExaminationOptions(req.auth!);
    res.status(200).json({ success: true, data: options });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleListExaminations(req: Request, res: Response) {
  const divisionId =
    typeof req.query.divisionId === "string" && req.query.divisionId.trim()
      ? req.query.divisionId.trim()
      : undefined;
  const subjectId =
    typeof req.query.subjectId === "string" && req.query.subjectId.trim()
      ? req.query.subjectId.trim()
      : undefined;
  const examTypeRaw =
    typeof req.query.examType === "string" && req.query.examType.trim()
      ? req.query.examType.trim().toUpperCase()
      : undefined;
  const statusRaw =
    typeof req.query.status === "string" && req.query.status.trim()
      ? req.query.status.trim().toUpperCase()
      : undefined;
  const fromDateRaw =
    typeof req.query.fromDate === "string" && req.query.fromDate.trim()
      ? req.query.fromDate.trim()
      : undefined;
  const toDateRaw =
    typeof req.query.toDate === "string" && req.query.toDate.trim()
      ? req.query.toDate.trim()
      : undefined;
  const search =
    typeof req.query.search === "string" && req.query.search.trim()
      ? req.query.search.trim().slice(0, 120)
      : undefined;
  const sortOrderRaw =
    typeof req.query.sortOrder === "string" && req.query.sortOrder.trim()
      ? req.query.sortOrder.trim().toLowerCase()
      : undefined;
  const pageRaw =
    typeof req.query.page === "string" && req.query.page.trim()
      ? Number(req.query.page)
      : 1;
  const pageSizeRaw =
    typeof req.query.pageSize === "string" && req.query.pageSize.trim()
      ? Number(req.query.pageSize)
      : 50;

  if (sortOrderRaw && sortOrderRaw !== "asc" && sortOrderRaw !== "desc") {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: 'sortOrder must be "asc" or "desc".' },
    });
    return;
  }
  if (!Number.isInteger(pageRaw) || pageRaw < 1) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "page must be a positive integer." },
    });
    return;
  }
  if (!Number.isInteger(pageSizeRaw) || pageSizeRaw < 1 || pageSizeRaw > 100) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "pageSize must be between 1 and 100." },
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
  if (subjectId && !isValidUuid(subjectId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "subjectId must be a valid UUID." },
    });
    return;
  }
  if (examTypeRaw && !isValidExamType(examTypeRaw)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid examination type filter." },
    });
    return;
  }
  if (statusRaw && !isValidStatusFilter(statusRaw)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Invalid status filter." },
    });
    return;
  }

  const fromDate = fromDateRaw ? parseDateYYYYMMDD(fromDateRaw) : undefined;
  const toDate = toDateRaw ? parseDateYYYYMMDD(toDateRaw) : undefined;
  if (fromDateRaw && !fromDate) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "fromDate must use YYYY-MM-DD format." },
    });
    return;
  }
  if (toDateRaw && !toDate) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "toDate must use YYYY-MM-DD format." },
    });
    return;
  }

  try {
    const data = await listExaminationsPaginated(req.auth!, {
      divisionId,
      subjectId,
      examType: examTypeRaw && isValidExamType(examTypeRaw) ? examTypeRaw : undefined,
      status: statusRaw && isValidStatusFilter(statusRaw) ? statusRaw : undefined,
      fromDate: fromDate ?? undefined,
      toDate: toDate ?? undefined,
      search,
      sortOrder: sortOrderRaw as "asc" | "desc" | undefined,
      page: pageRaw,
      pageSize: pageSizeRaw,
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleGetExamination(req: Request, res: Response) {
  const examId = String(req.params.examId ?? "").trim();
  if (!isValidUuid(examId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "examId must be a valid UUID." },
    });
    return;
  }

  try {
    const examination = await getExaminationById(req.auth!, examId);
    res.status(200).json({ success: true, data: { examination } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleCreateExamination(req: Request, res: Response) {
  const v = validateCreateExamination(req.body);
  if (!v.data) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: v.errors[0] ?? "Invalid examination details.",
        details: v.errors,
      },
    });
    return;
  }

  try {
    const examination = await createExamination(req.auth!, v.data);
    res.status(201).json({ success: true, data: { examination } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleUpdateExamination(req: Request, res: Response) {
  const examId = String(req.params.examId ?? "").trim();
  if (!isValidUuid(examId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "examId must be a valid UUID." },
    });
    return;
  }

  const v = validateUpdateExamination(req.body);
  if (!v.data) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: v.errors[0] ?? "Invalid examination update.",
        details: v.errors,
      },
    });
    return;
  }

  try {
    const examination = await updateExamination(req.auth!, examId, v.data);
    res.status(200).json({ success: true, data: { examination } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleCancelExamination(req: Request, res: Response) {
  const examId = String(req.params.examId ?? "").trim();
  if (!isValidUuid(examId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "examId must be a valid UUID." },
    });
    return;
  }

  try {
    const examination = await cancelExamination(req.auth!, examId);
    res.status(200).json({ success: true, data: { examination } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleRestoreExamination(req: Request, res: Response) {
  const examId = String(req.params.examId ?? "").trim();
  if (!isValidUuid(examId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "examId must be a valid UUID." },
    });
    return;
  }

  try {
    const examination = await restoreExamination(req.auth!, examId);
    res.status(200).json({ success: true, data: { examination } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleDeleteExamination(req: Request, res: Response) {
  const examId = String(req.params.examId ?? "").trim();
  if (!isValidUuid(examId)) {
    res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "examId must be a valid UUID." },
    });
    return;
  }

  try {
    await deleteExamination(req.auth!, examId);
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (error) {
    handleError(res, error);
  }
}
