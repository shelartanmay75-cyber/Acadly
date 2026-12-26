import type { UserRole } from "@prisma/client";
import type { Request, Response } from "express";
import { VALID_USER_ROLES } from "../config/permissions";
import { DatabaseConnectionError } from "../config/prisma";
import { AuthorizationError } from "../services/authorization.service";
import { assignInstitutionRole } from "../services/role.service";
import { isValidUuid } from "../validators/student.validator";

export async function handleAssignRole(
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

  const body = req.body as Record<string, unknown> | undefined;
  const targetUserId =
    typeof body?.userId === "string" ? body.userId.trim() : "";
  const institutionId =
    typeof body?.institutionId === "string" ? body.institutionId.trim() : "";
  const roleRaw = typeof body?.role === "string" ? body.role.trim().toUpperCase() : "";

  if (!isValidUuid(targetUserId) || !isValidUuid(institutionId)) {
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "userId and institutionId must be valid UUIDs.",
      },
    });
    return;
  }

  if (!VALID_USER_ROLES.has(roleRaw as UserRole)) {
    res.status(400).json({
      success: false,
      error: {
        code: "INVALID_ROLE",
        message: `Invalid role "${roleRaw}". Allowed roles: SUPER_ADMIN, MANAGER, STUDENT.`,
      },
    });
    return;
  }

  try {
    const membership = await assignInstitutionRole(req.auth, {
      targetUserId,
      institutionId,
      role: roleRaw as UserRole,
    });

    res.status(200).json({
      success: true,
      data: { roleAssignment: membership },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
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
        message: "An unexpected error occurred while assigning the role.",
      },
    });
  }
}
