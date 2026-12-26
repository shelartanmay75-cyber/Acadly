import type { Request, Response } from "express";
import { DatabaseConnectionError } from "../config/prisma";
import {
  AcademicsServiceError,
  createDepartment,
  createDivision,
  createSubject,
  deleteDepartment,
  deleteDivision,
  deleteSubject,
  getAcademicsMeta,
  getDepartmentById,
  getDivisionById,
  listDepartments,
  listDivisions,
  listSubjects,
  updateDepartment,
  updateDivision,
  updateSubject,
} from "../services/academics.service";
import {
  validateCreateDepartment,
  validateCreateDivision,
  validateCreateSubject,
  validateUpdateDepartment,
  validateUpdateDivision,
  validateUpdateSubject,
} from "../validators/academics.validator";
import { isValidUuid } from "../validators/student.validator";

function handleError(res: Response, error: unknown): void {
  if (error instanceof AcademicsServiceError) {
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
      message: "An unexpected error occurred while processing academic records.",
    },
  });
}

function sendValidationError(res: Response, errors: string[]): void {
  res.status(400).json({
    success: false,
    error: {
      code: "VALIDATION_ERROR",
      message: errors[0] ?? "Invalid request data.",
      details: errors,
    },
  });
}

// --- Meta ---
export async function handleGetAcademicsMeta(req: Request, res: Response) {
  try {
    const meta = await getAcademicsMeta(req.auth!);
    res.status(200).json({ success: true, data: meta });
  } catch (error) {
    handleError(res, error);
  }
}

// --- Departments ---
export async function handleListDepartments(req: Request, res: Response) {
  try {
    const departments = await listDepartments(req.auth!);
    res.status(200).json({ success: true, data: { departments } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleGetDepartmentById(req: Request, res: Response) {
  const id = String(req.params.departmentId ?? "").trim();
  if (!isValidUuid(id)) {
    sendValidationError(res, ["departmentId must be a valid UUID."]);
    return;
  }
  try {
    const department = await getDepartmentById(req.auth!, id);
    res.status(200).json({ success: true, data: { department } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleCreateDepartment(req: Request, res: Response) {
  const v = validateCreateDepartment(req.body);
  if (!v.data) {
    sendValidationError(res, v.errors);
    return;
  }
  try {
    const department = await createDepartment(req.auth!, v.data);
    res.status(201).json({ success: true, data: { department } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleUpdateDepartment(req: Request, res: Response) {
  const id = String(req.params.departmentId ?? "").trim();
  if (!isValidUuid(id)) {
    sendValidationError(res, ["departmentId must be a valid UUID."]);
    return;
  }
  const v = validateUpdateDepartment(req.body);
  if (!v.data) {
    sendValidationError(res, v.errors);
    return;
  }
  try {
    const department = await updateDepartment(req.auth!, id, v.data);
    res.status(200).json({ success: true, data: { department } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleDeleteDepartment(req: Request, res: Response) {
  const id = String(req.params.departmentId ?? "").trim();
  if (!isValidUuid(id)) {
    sendValidationError(res, ["departmentId must be a valid UUID."]);
    return;
  }
  try {
    await deleteDepartment(req.auth!, id);
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (error) {
    handleError(res, error);
  }
}

// --- Divisions ---
export async function handleListDivisions(req: Request, res: Response) {
  const departmentId =
    typeof req.query.departmentId === "string" && req.query.departmentId.trim()
      ? req.query.departmentId.trim()
      : undefined;
  if (departmentId && !isValidUuid(departmentId)) {
    sendValidationError(res, ["departmentId filter must be a valid UUID."]);
    return;
  }
  try {
    const divisions = await listDivisions(req.auth!, departmentId);
    res.status(200).json({ success: true, data: { divisions } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleGetDivisionById(req: Request, res: Response) {
  const id = String(req.params.divisionId ?? "").trim();
  if (!isValidUuid(id)) {
    sendValidationError(res, ["divisionId must be a valid UUID."]);
    return;
  }
  try {
    const division = await getDivisionById(req.auth!, id);
    res.status(200).json({ success: true, data: { division } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleCreateDivision(req: Request, res: Response) {
  const v = validateCreateDivision(req.body);
  if (!v.data) {
    sendValidationError(res, v.errors);
    return;
  }
  try {
    const division = await createDivision(req.auth!, v.data);
    res.status(201).json({ success: true, data: { division } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleUpdateDivision(req: Request, res: Response) {
  const id = String(req.params.divisionId ?? "").trim();
  if (!isValidUuid(id)) {
    sendValidationError(res, ["divisionId must be a valid UUID."]);
    return;
  }
  const v = validateUpdateDivision(req.body);
  if (!v.data) {
    sendValidationError(res, v.errors);
    return;
  }
  try {
    const division = await updateDivision(req.auth!, id, v.data);
    res.status(200).json({ success: true, data: { division } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleDeleteDivision(req: Request, res: Response) {
  const id = String(req.params.divisionId ?? "").trim();
  if (!isValidUuid(id)) {
    sendValidationError(res, ["divisionId must be a valid UUID."]);
    return;
  }
  try {
    await deleteDivision(req.auth!, id);
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (error) {
    handleError(res, error);
  }
}

// --- Subjects ---
export async function handleListSubjects(req: Request, res: Response) {
  const departmentId =
    typeof req.query.departmentId === "string" && req.query.departmentId.trim()
      ? req.query.departmentId.trim()
      : undefined;
  if (departmentId && !isValidUuid(departmentId)) {
    sendValidationError(res, ["departmentId filter must be a valid UUID."]);
    return;
  }
  try {
    const subjects = await listSubjects(req.auth!, departmentId);
    res.status(200).json({ success: true, data: { subjects } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleCreateSubject(req: Request, res: Response) {
  const v = validateCreateSubject(req.body);
  if (!v.data) {
    sendValidationError(res, v.errors);
    return;
  }
  try {
    const subject = await createSubject(req.auth!, v.data);
    res.status(201).json({ success: true, data: { subject } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleUpdateSubject(req: Request, res: Response) {
  const id = String(req.params.subjectId ?? "").trim();
  if (!isValidUuid(id)) {
    sendValidationError(res, ["subjectId must be a valid UUID."]);
    return;
  }
  const v = validateUpdateSubject(req.body);
  if (!v.data) {
    sendValidationError(res, v.errors);
    return;
  }
  try {
    const subject = await updateSubject(req.auth!, id, v.data);
    res.status(200).json({ success: true, data: { subject } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleDeleteSubject(req: Request, res: Response) {
  const id = String(req.params.subjectId ?? "").trim();
  if (!isValidUuid(id)) {
    sendValidationError(res, ["subjectId must be a valid UUID."]);
    return;
  }
  try {
    await deleteSubject(req.auth!, id);
    res.status(200).json({ success: true, data: { deleted: true } });
  } catch (error) {
    handleError(res, error);
  }
}
