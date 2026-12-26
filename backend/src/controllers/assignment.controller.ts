import type { Request, Response } from "express";
import { DatabaseConnectionError } from "../config/prisma";
import {
  AssignmentServiceError,
  createAssignment,
  getAssignmentFormOptions,
  listAssignments,
  publishAssignment,
} from "../services/assignment.service";
import { AuthorizationError } from "../services/authorization.service";
import {
  validateAssignmentListFilters,
  validateCreateAssignment,
} from "../validators/assignment.validator";
import { isValidUuid } from "../validators/student.validator";

function handleError(res: Response, error: unknown): void {
  if (error instanceof AssignmentServiceError || error instanceof AuthorizationError) {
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
      message: "An unexpected error occurred while processing assignments.",
    },
  });
}

export async function handleGetAssignmentOptions(req: Request, res: Response) {
  try {
    const options = await getAssignmentFormOptions(req.auth!);
    res.status(200).json({ success: true, data: options });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleListAssignments(req: Request, res: Response) {
  const v = validateAssignmentListFilters(req.query as Record<string, unknown>);
  if (!v.filters) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: v.errors[0] ?? "Invalid filters.",
        details: v.errors,
      },
    });
    return;
  }

  try {
    const assignments = await listAssignments(req.auth!, v.filters);
    res.status(200).json({ success: true, data: { assignments } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handleCreateAssignment(req: Request, res: Response) {
  const v = validateCreateAssignment(req.body);
  if (!v.data) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: v.errors[0] ?? "Invalid assignment payload.",
        details: v.errors,
      },
    });
    return;
  }

  try {
    const assignment = await createAssignment(req.auth!, v.data);
    res.status(201).json({ success: true, data: { assignment } });
  } catch (error) {
    handleError(res, error);
  }
}

export async function handlePublishAssignment(req: Request, res: Response) {
  const id = String(req.params.assignmentId ?? "").trim();
  if (!isValidUuid(id)) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "assignmentId must be a valid UUID.",
      },
    });
    return;
  }

  try {
    const assignment = await publishAssignment(req.auth!, id);
    res.status(200).json({ success: true, data: { assignment } });
  } catch (error) {
    handleError(res, error);
  }
}
