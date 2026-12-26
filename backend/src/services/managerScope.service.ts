import type { AuthenticatedAcadlyUser } from "../types/auth.types";

/**
 * Checks whether the authenticated user holds an active Manager or Super Admin
 * role (or platform admin privilege). Students always return false.
 */
export function hasAnyManagerAuthority(auth: AuthenticatedAcadlyUser): boolean {
  if (auth.isPlatformAdmin) {
    return true;
  }

  const hasInstitutionAdmin = auth.institutionRoles.some(
    (r) => r.role === "SUPER_ADMIN"
  );
  if (hasInstitutionAdmin) {
    return true;
  }

  return auth.institutionRoles.some(
    (r) =>
      r.role === "MANAGER" &&
      auth.managerProfiles.some((m) => m.institutionId === r.institutionId)
  );
}

/**
 * Returns the list of institution IDs where the user holds active Manager or
 * Super Admin authority. Empty array when platform admin (meaning all).
 */
export function getManagedInstitutionIds(
  auth: AuthenticatedAcadlyUser
): string[] {
  const ids = new Set<string>();

  for (const membership of auth.institutionRoles) {
    if (membership.role === "SUPER_ADMIN") {
      ids.add(membership.institutionId);
    } else if (
      membership.role === "MANAGER" &&
      auth.managerProfiles.some(
        (m) => m.institutionId === membership.institutionId
      )
    ) {
      ids.add(membership.institutionId);
    }
  }

  return Array.from(ids);
}

/**
 * Verifies whether the authenticated manager/admin is authorised to manage
 * records for a specific (institutionId, departmentId, divisionId) tuple.
 *
 * Security invariant: Client-supplied IDs are never trusted on their own; they
 * must match the caller's server-resolved institution roles and ManagerScope rows.
 */
export function canManageDivision(
  auth: AuthenticatedAcadlyUser,
  institutionId: string,
  departmentId: string,
  divisionId: string
): boolean {
  if (auth.isPlatformAdmin) {
    return true;
  }

  const isInstitutionSuperAdmin = auth.institutionRoles.some(
    (r) => r.institutionId === institutionId && r.role === "SUPER_ADMIN"
  );
  if (isInstitutionSuperAdmin) {
    return true;
  }

  const hasManagerRole = auth.institutionRoles.some(
    (r) => r.institutionId === institutionId && r.role === "MANAGER"
  );
  if (!hasManagerRole) {
    return false;
  }

  const managerProfile = auth.managerProfiles.find(
    (m) => m.institutionId === institutionId
  );
  if (!managerProfile) {
    return false;
  }

  return managerProfile.scopes.some((scope) => {
    if (scope.scopeType === "INSTITUTION") {
      return true;
    }
    if (scope.scopeType === "DEPARTMENT" && scope.departmentId === departmentId) {
      return true;
    }
    if (scope.scopeType === "DIVISION" && scope.divisionId === divisionId) {
      return true;
    }
    return false;
  });
}

/**
 * Checks whether the caller has institution-wide management authority
 * (platform admin, institution SUPER_ADMIN, or MANAGER with INSTITUTION scope).
 */
export function canManageInstitution(
  auth: AuthenticatedAcadlyUser,
  institutionId: string
): boolean {
  if (auth.isPlatformAdmin) {
    return true;
  }

  const isInstitutionSuperAdmin = auth.institutionRoles.some(
    (r) => r.institutionId === institutionId && r.role === "SUPER_ADMIN"
  );
  if (isInstitutionSuperAdmin) {
    return true;
  }

  const hasManagerRole = auth.institutionRoles.some(
    (r) => r.institutionId === institutionId && r.role === "MANAGER"
  );
  if (!hasManagerRole) {
    return false;
  }

  const managerProfile = auth.managerProfiles.find(
    (m) => m.institutionId === institutionId
  );
  return Boolean(
    managerProfile?.scopes.some((s) => s.scopeType === "INSTITUTION")
  );
}

/**
 * Checks whether the caller can manage a department (create/edit divisions or
 * subjects inside it). Requires platform admin, institution SUPER_ADMIN, or
 * MANAGER with INSTITUTION scope or DEPARTMENT scope matching `departmentId`.
 * Division-only managers return false.
 */
export function canManageDepartment(
  auth: AuthenticatedAcadlyUser,
  institutionId: string,
  departmentId: string
): boolean {
  if (canManageInstitution(auth, institutionId)) {
    return true;
  }

  const hasManagerRole = auth.institutionRoles.some(
    (r) => r.institutionId === institutionId && r.role === "MANAGER"
  );
  if (!hasManagerRole) {
    return false;
  }

  const managerProfile = auth.managerProfiles.find(
    (m) => m.institutionId === institutionId
  );
  return Boolean(
    managerProfile?.scopes.some(
      (s) => s.scopeType === "DEPARTMENT" && s.departmentId === departmentId
    )
  );
}

/**
 * Checks whether the authenticated user has manager access to at least one
 * scope inside the given institution.
 */
export function canAccessInstitutionAsManager(
  auth: AuthenticatedAcadlyUser,
  institutionId: string
): boolean {
  if (auth.isPlatformAdmin) {
    return true;
  }

  return getManagedInstitutionIds(auth).includes(institutionId);
}
