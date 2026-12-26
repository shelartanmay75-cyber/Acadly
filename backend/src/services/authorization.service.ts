import type { AssignmentStatus, UserRole } from "@prisma/client";
import {
  PLATFORM_ONLY_PERMISSIONS,
  ROLE_PERMISSIONS,
  VALID_USER_ROLES,
  type Permission,
} from "../config/permissions";
import { getPrismaClient } from "../config/prisma";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import {
  canAccessInstitutionAsManager,
  canManageDivision,
} from "./managerScope.service";

export class AuthorizationError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 403) {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function isPlatformSuperAdmin(auth: AuthenticatedAcadlyUser): boolean {
  return auth.isPlatformAdmin === true;
}

/**
 * Returns the active roles held by the user, optionally scoped to one institution.
 * A manager role counts only when accompanied by an active Manager profile in
 * the same institution.
 */
export function getEffectiveRoles(
  auth: AuthenticatedAcadlyUser,
  institutionId?: string
): UserRole[] {
  const roles = new Set<UserRole>();

  for (const membership of auth.institutionRoles) {
    if (institutionId && membership.institutionId !== institutionId) {
      continue;
    }

    if (membership.role === "MANAGER") {
      const hasActiveProfile = auth.managerProfiles.some(
        (m) => m.institutionId === membership.institutionId
      );
      if (!hasActiveProfile) {
        continue;
      }
    }

    if (membership.role === "STUDENT") {
      const hasStudentProfile = auth.studentProfiles.some(
        (s) => s.institutionId === membership.institutionId
      );
      if (!hasStudentProfile) {
        continue;
      }
    }

    roles.add(membership.role);
  }

  return Array.from(roles);
}

export function hasRole(
  auth: AuthenticatedAcadlyUser,
  allowedRoles: readonly UserRole[],
  institutionId?: string
): boolean {
  if (isPlatformSuperAdmin(auth)) {
    return true;
  }

  const effectiveRoles = getEffectiveRoles(auth, institutionId);
  return allowedRoles.some((role) => effectiveRoles.includes(role));
}

export function hasPermission(
  auth: AuthenticatedAcadlyUser,
  permission: Permission,
  institutionId?: string
): boolean {
  if (isPlatformSuperAdmin(auth)) {
    return true;
  }

  if (PLATFORM_ONLY_PERMISSIONS.has(permission)) {
    return false;
  }

  const effectiveRoles = getEffectiveRoles(auth, institutionId);
  return effectiveRoles.some((role) => ROLE_PERMISSIONS[role].has(permission));
}

export function assertPermission(
  auth: AuthenticatedAcadlyUser,
  permission: Permission,
  institutionId?: string
): void {
  if (!hasPermission(auth, permission, institutionId)) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "You do not have permission to perform this action.",
      403
    );
  }
}

export function isStudentInDivision(
  auth: AuthenticatedAcadlyUser,
  institutionId: string,
  divisionId: string
): boolean {
  const hasActiveStudentRole = auth.institutionRoles.some(
    (r) => r.institutionId === institutionId && r.role === "STUDENT"
  );
  if (!hasActiveStudentRole) {
    return false;
  }

  return auth.studentProfiles.some(
    (s) => s.institutionId === institutionId && s.divisionId === divisionId
  );
}

/**
 * Prevents IDOR on individual student profiles:
 * - Platform Super Admin: allowed.
 * - Manager / Institution Super Admin: allowed only within assigned scope.
 * - Student: allowed ONLY for their own student record.
 */
export function assertCanAccessStudentRecord(
  auth: AuthenticatedAcadlyUser,
  student: {
    userId: string;
    institutionId: string;
    departmentId: string;
    divisionId: string;
  }
): void {
  if (isPlatformSuperAdmin(auth)) {
    return;
  }

  if (
    canManageDivision(
      auth,
      student.institutionId,
      student.departmentId,
      student.divisionId
    )
  ) {
    return;
  }

  if (
    student.userId === auth.userId &&
    hasPermission(auth, "student:profile:self:read", student.institutionId)
  ) {
    return;
  }

  throw new AuthorizationError(
    "FORBIDDEN",
    "You are not authorised to access this student record.",
    403
  );
}

/**
 * Enforces division-level class progress visibility: only platform admins,
 * managers/admins scoped to that division, or students enrolled in that exact
 * division may view division progress.
 */
export function assertCanViewDivisionProgress(
  auth: AuthenticatedAcadlyUser,
  institutionId: string,
  departmentId: string,
  divisionId: string
): void {
  if (canManageDivision(auth, institutionId, departmentId, divisionId)) {
    return;
  }

  if (isStudentInDivision(auth, institutionId, divisionId)) {
    return;
  }

  throw new AuthorizationError(
    "FORBIDDEN",
    "You are not authorised to view class progress for this division.",
    403
  );
}

/**
 * Ensures a manager can create, modify, or publish an assignment ONLY when
 * every target division belongs to the same institution and lies inside the
 * manager's authorised scope. Students are always denied.
 */
export function assertCanManageAssignmentForDivisions(
  auth: AuthenticatedAcadlyUser,
  institutionId: string,
  divisions: Array<{ id: string; institutionId: string; departmentId: string }>
): void {
  assertPermission(auth, "assignment:manage", institutionId);

  if (divisions.length === 0) {
    throw new AuthorizationError(
      "INVALID_SCOPE",
      "At least one target division is required.",
      400
    );
  }

  for (const division of divisions) {
    if (division.institutionId !== institutionId) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "Target divisions must belong to the same institution.",
        403
      );
    }

    if (
      !canManageDivision(
        auth,
        division.institutionId,
        division.departmentId,
        division.id
      )
    ) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "You are not authorised to manage assignments for one or more selected divisions.",
        403
      );
    }
  }
}

/**
 * Enforces Acadly's assignment completion rules:
 * 1. The assignment must be PUBLISHED.
 * 2. The student must belong to one of its target divisions in the same institution.
 * 3. The student may update ONLY their own completion record.
 */
export function assertCanUpdateAssignmentCompletion(
  auth: AuthenticatedAcadlyUser,
  assignment: {
    institutionId: string;
    status: AssignmentStatus;
    targetDivisionIds: readonly string[];
  },
  targetStudent: {
    userId: string;
    institutionId: string;
    divisionId: string;
  }
): void {
  if (targetStudent.userId !== auth.userId) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "Students can update only their own assignment completion records.",
      403
    );
  }

  assertPermission(
    auth,
    "assignment:completion:self:update",
    assignment.institutionId
  );

  if (assignment.status !== "PUBLISHED") {
    throw new AuthorizationError(
      "ASSIGNMENT_NOT_PUBLISHED",
      "Only published assignments can be marked as completed or pending.",
      403
    );
  }

  if (targetStudent.institutionId !== assignment.institutionId) {
    throw new AuthorizationError(
      "FORBIDDEN_SCOPE",
      "You cannot update completion for an assignment outside your institution.",
      403
    );
  }

  if (!assignment.targetDivisionIds.includes(targetStudent.divisionId)) {
    throw new AuthorizationError(
      "FORBIDDEN_SCOPE",
      "You can update completion only for assignments assigned to your division.",
      403
    );
  }
}

/**
 * Enforces role assignment governance:
 * - No user may promote themselves or modify their own role.
 * - Target role must be a valid Acadly `UserRole`.
 * - Assigning `SUPER_ADMIN` requires platform-level Super Admin privileges.
 * - Assigning `MANAGER` or `STUDENT` requires platform-level Super Admin OR
 *   institution-level `SUPER_ADMIN` strictly inside `targetInstitutionId`.
 * - Managers and Students can never assign or modify roles.
 */
export function assertRoleAssignmentAllowed(
  actor: AuthenticatedAcadlyUser,
  input: {
    targetUserId: string;
    targetInstitutionId: string;
    role: UserRole;
  }
): void {
  if (!VALID_USER_ROLES.has(input.role)) {
    throw new AuthorizationError(
      "INVALID_ROLE",
      `Invalid role "${String(input.role)}". Allowed roles: SUPER_ADMIN, MANAGER, STUDENT.`,
      400
    );
  }

  if (actor.userId === input.targetUserId) {
    throw new AuthorizationError(
      "SELF_ROLE_MODIFICATION_FORBIDDEN",
      "Users cannot assign, revoke, or elevate their own role.",
      403
    );
  }

  if (input.role === "SUPER_ADMIN") {
    if (!isPlatformSuperAdmin(actor)) {
      throw new AuthorizationError(
        "FORBIDDEN",
        "Only platform Super Admins can assign the SUPER_ADMIN role.",
        403
      );
    }
    return;
  }

  if (!hasPermission(actor, "role:assign", input.targetInstitutionId)) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "Only authorised Super Admins can assign roles within this institution.",
      403
    );
  }
}

/**
 * Prevents any user from modifying their own institution scope or granting
 * themselves manager scope.
 */
export function assertScopeModificationAllowed(
  actor: AuthenticatedAcadlyUser,
  targetManagerUserId: string,
  institutionId: string
): void {
  if (actor.userId === targetManagerUserId) {
    throw new AuthorizationError(
      "SELF_SCOPE_MODIFICATION_FORBIDDEN",
      "Users cannot modify their own institution or division scope.",
      403
    );
  }

  if (!hasPermission(actor, "manager:manage", institutionId)) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "Only authorised Super Admins can modify manager scopes for this institution.",
      403
    );
  }
}

/**
 * Ensures the caller holds active management access to the specified institution.
 */
export function assertInstitutionManagementAccess(
  auth: AuthenticatedAcadlyUser,
  institutionId: string
): void {
  if (!canAccessInstitutionAsManager(auth, institutionId)) {
    throw new AuthorizationError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to access resources in this institution.",
      403
    );
  }
}

/**
 * Loads a Division from PostgreSQL and verifies the authenticated caller has
 * management scope over it (prevents spoofed institutionId/departmentId IDOR).
 */
export async function authorizeDivisionManagement(
  auth: AuthenticatedAcadlyUser,
  divisionId: string
): Promise<{ id: string; institutionId: string; departmentId: string }> {
  const prisma = getPrismaClient();
  const division = await prisma.division.findUnique({
    where: { id: divisionId },
    select: { id: true, institutionId: true, departmentId: true, isActive: true },
  });

  if (!division || !division.isActive) {
    throw new AuthorizationError("NOT_FOUND", "Division not found.", 404);
  }

  if (
    !canManageDivision(
      auth,
      division.institutionId,
      division.departmentId,
      division.id
    )
  ) {
    throw new AuthorizationError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to access or modify this division.",
      403
    );
  }

  return {
    id: division.id,
    institutionId: division.institutionId,
    departmentId: division.departmentId,
  };
}
