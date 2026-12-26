import type { UserRole } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import type { Permission } from "../config/permissions";
import { DatabaseConnectionError, getPrismaClient } from "../config/prisma";
import {
  assertCanAccessStudentRecord,
  assertInstitutionManagementAccess,
  AuthorizationError,
  authorizeDivisionManagement,
  hasPermission,
  hasRole,
  isPlatformSuperAdmin,
} from "../services/authorization.service";
import { isValidUuid } from "../validators/student.validator";

type IdExtractor = (req: Request) => string | undefined;

function sendAuthzError(res: Response, error: unknown): void {
  if (error instanceof AuthorizationError) {
    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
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
      code: "INTERNAL_AUTHZ_ERROR",
      message: "An unexpected error occurred while checking permissions.",
    },
  });
}

function ensureAuthenticated(req: Request, res: Response): boolean {
  if (!req.auth) {
    res.status(401).json({
      success: false,
      error: {
        code: "MISSING_TOKEN",
        message: "Authentication required.",
      },
    });
    return false;
  }
  return true;
}

/**
 * Restricts an endpoint strictly to platform-level Super Admins.
 */
export function requirePlatformAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!ensureAuthenticated(req, res)) {
    return;
  }

  if (!isPlatformSuperAdmin(req.auth!)) {
    sendAuthzError(
      res,
      new AuthorizationError(
        "FORBIDDEN",
        "Platform Super Admin privileges are required for this action.",
        403
      )
    );
    return;
  }

  next();
}

/**
 * Restricts an endpoint to callers holding at least one of `allowedRoles`
 * (optionally checked strictly within an institution resolved by `getInstitutionId`).
 */
export function requireRole(
  allowedRoles: readonly UserRole[],
  getInstitutionId?: IdExtractor
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!ensureAuthenticated(req, res)) {
      return;
    }

    const institutionId = getInstitutionId?.(req);
    if (!hasRole(req.auth!, allowedRoles, institutionId)) {
      sendAuthzError(
        res,
        new AuthorizationError(
          "FORBIDDEN",
          "You do not have the required role to perform this action.",
          403
        )
      );
      return;
    }

    next();
  };
}

/**
 * Checks a centralised permission from `ROLE_PERMISSIONS` (and `PLATFORM_ONLY_PERMISSIONS`),
 * optionally scoped to a specific institution.
 */
export function requirePermission(
  permission: Permission,
  getInstitutionId?: IdExtractor
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!ensureAuthenticated(req, res)) {
      return;
    }

    const institutionId = getInstitutionId?.(req);
    if (!hasPermission(req.auth!, permission, institutionId)) {
      sendAuthzError(
        res,
        new AuthorizationError(
          "FORBIDDEN",
          "You do not have permission to perform this action.",
          403
        )
      );
      return;
    }

    next();
  };
}

/**
 * Verifies the caller has active management authority within the institution
 * identified by `getInstitutionId`.
 */
export function requireInstitutionScope(getInstitutionId: IdExtractor) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!ensureAuthenticated(req, res)) {
      return;
    }

    const institutionId = getInstitutionId(req);
    if (!institutionId) {
      sendAuthzError(
        res,
        new AuthorizationError("MISSING_INSTITUTION", "institutionId is required.", 400)
      );
      return;
    }

    try {
      assertInstitutionManagementAccess(req.auth!, institutionId);
      next();
    } catch (error) {
      sendAuthzError(res, error);
    }
  };
}

/**
 * Loads the target Division from PostgreSQL and verifies the authenticated
 * manager/admin is authorised to access it (prevents IDOR & spoofed scope IDs).
 */
export function requireDivisionScope(getDivisionId: IdExtractor) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    if (!ensureAuthenticated(req, res)) {
      return;
    }

    const divisionId = getDivisionId(req);
    if (!divisionId) {
      sendAuthzError(
        res,
        new AuthorizationError("MISSING_DIVISION", "divisionId is required.", 400)
      );
      return;
    }

    if (!isValidUuid(divisionId)) {
      sendAuthzError(
        res,
        new AuthorizationError("VALIDATION_ERROR", "divisionId must be a valid UUID.", 400)
      );
      return;
    }

    try {
      await authorizeDivisionManagement(req.auth!, divisionId);
      next();
    } catch (error) {
      sendAuthzError(res, error);
    }
  };
}

/**
 * Loads the target Student record from PostgreSQL and enforces record-level
 * access: self-access for students, division/department/institution scope for
 * managers, or platform Super Admin.
 */
export function requireStudentRecordAccess(getStudentId: IdExtractor) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    if (!ensureAuthenticated(req, res)) {
      return;
    }

    const studentId = getStudentId(req);
    if (!studentId) {
      sendAuthzError(
        res,
        new AuthorizationError("MISSING_STUDENT_ID", "studentId is required.", 400)
      );
      return;
    }

    if (!isValidUuid(studentId)) {
      sendAuthzError(
        res,
        new AuthorizationError("VALIDATION_ERROR", "studentId must be a valid UUID.", 400)
      );
      return;
    }

    try {
      const prisma = getPrismaClient();
      const student = await prisma.student.findUnique({
        where: { id: studentId },
        select: {
          id: true,
          userId: true,
          institutionId: true,
          departmentId: true,
          divisionId: true,
        },
      });

      if (!student) {
        sendAuthzError(
          res,
          new AuthorizationError("NOT_FOUND", "Student record not found.", 404)
        );
        return;
      }

      assertCanAccessStudentRecord(req.auth!, student);
      next();
    } catch (error) {
      sendAuthzError(res, error);
    }
  };
}
