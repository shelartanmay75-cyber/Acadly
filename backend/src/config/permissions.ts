import type { UserRole } from "@prisma/client";

/**
 * Centralised permission catalogue for Acadly.
 * Maps directly onto existing Prisma `UserRole` values and `User.isPlatformAdmin`.
 * Do NOT create duplicate role enums or trust client-supplied permission claims.
 */
export const PERMISSIONS = {
  // Platform-level (isPlatformAdmin === true only)
  PLATFORM_SETTINGS_MANAGE: "platform:settings:manage",
  PLATFORM_ANALYTICS_VIEW: "platform:analytics:view",
  INSTITUTION_MANAGE: "institution:manage",

  // Role & Manager governance (Platform Super Admin; Institution Super Admin within own institution)
  MANAGER_MANAGE: "manager:manage",
  ROLE_ASSIGN: "role:assign",

  // Student management (Manager within scope / Super Admin)
  STUDENT_MANAGE: "student:manage",
  STUDENT_IMPORT: "student:import",
  STUDENT_READ_SCOPED: "student:read:scoped",

  // Self-service student profile
  STUDENT_PROFILE_SELF_READ: "student:profile:self:read",

  // Academic coordination
  ASSIGNMENT_MANAGE: "assignment:manage",
  ASSIGNMENT_PUBLISH: "assignment:publish",
  ASSIGNMENT_READ: "assignment:read",
  ASSIGNMENT_COMPLETION_SELF_UPDATE: "assignment:completion:self:update",

  RESOURCE_MANAGE: "resource:manage",
  RESOURCE_READ: "resource:read",

  TIMETABLE_MANAGE: "timetable:manage",
  TIMETABLE_READ: "timetable:read",

  EXAMINATION_MANAGE: "examination:manage",
  EXAMINATION_READ: "examination:read",

  ANNOUNCEMENT_MANAGE: "announcement:manage",
  ANNOUNCEMENT_READ: "announcement:read",

  DIVISION_PROGRESS_READ: "division:progress:read",
  ANALYTICS_ACADEMIC_VIEW: "analytics:academic:view",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/**
 * Permissions strictly reserved for platform-level Super Admins
 * (`User.isPlatformAdmin === true`). Institution-scoped roles never receive these.
 */
export const PLATFORM_ONLY_PERMISSIONS: ReadonlySet<Permission> =
  new Set<Permission>([
    PERMISSIONS.PLATFORM_SETTINGS_MANAGE,
    PERMISSIONS.PLATFORM_ANALYTICS_VIEW,
    PERMISSIONS.INSTITUTION_MANAGE,
  ]);

/**
 * Single source of truth mapping each Acadly role to its allowed permissions.
 * Record-level scope (institution / department / division / ownership) is ALWAYS
 * enforced separately by `authorization.service.ts`.
 */
export const ROLE_PERMISSIONS: Readonly<
  Record<UserRole, ReadonlySet<Permission>>
> = {
  SUPER_ADMIN: new Set<Permission>([
    PERMISSIONS.MANAGER_MANAGE,
    PERMISSIONS.ROLE_ASSIGN,
    PERMISSIONS.STUDENT_MANAGE,
    PERMISSIONS.STUDENT_IMPORT,
    PERMISSIONS.STUDENT_READ_SCOPED,
    PERMISSIONS.ASSIGNMENT_MANAGE,
    PERMISSIONS.ASSIGNMENT_PUBLISH,
    PERMISSIONS.ASSIGNMENT_READ,
    PERMISSIONS.RESOURCE_MANAGE,
    PERMISSIONS.RESOURCE_READ,
    PERMISSIONS.TIMETABLE_MANAGE,
    PERMISSIONS.TIMETABLE_READ,
    PERMISSIONS.EXAMINATION_MANAGE,
    PERMISSIONS.EXAMINATION_READ,
    PERMISSIONS.ANNOUNCEMENT_MANAGE,
    PERMISSIONS.ANNOUNCEMENT_READ,
    PERMISSIONS.DIVISION_PROGRESS_READ,
    PERMISSIONS.ANALYTICS_ACADEMIC_VIEW,
  ]),
  MANAGER: new Set<Permission>([
    PERMISSIONS.STUDENT_MANAGE,
    PERMISSIONS.STUDENT_IMPORT,
    PERMISSIONS.STUDENT_READ_SCOPED,
    PERMISSIONS.ASSIGNMENT_MANAGE,
    PERMISSIONS.ASSIGNMENT_PUBLISH,
    PERMISSIONS.ASSIGNMENT_READ,
    PERMISSIONS.RESOURCE_MANAGE,
    PERMISSIONS.RESOURCE_READ,
    PERMISSIONS.TIMETABLE_MANAGE,
    PERMISSIONS.TIMETABLE_READ,
    PERMISSIONS.EXAMINATION_MANAGE,
    PERMISSIONS.EXAMINATION_READ,
    PERMISSIONS.ANNOUNCEMENT_MANAGE,
    PERMISSIONS.ANNOUNCEMENT_READ,
    PERMISSIONS.DIVISION_PROGRESS_READ,
    PERMISSIONS.ANALYTICS_ACADEMIC_VIEW,
  ]),
  STUDENT: new Set<Permission>([
    PERMISSIONS.STUDENT_PROFILE_SELF_READ,
    PERMISSIONS.ASSIGNMENT_READ,
    PERMISSIONS.ASSIGNMENT_COMPLETION_SELF_UPDATE,
    PERMISSIONS.RESOURCE_READ,
    PERMISSIONS.TIMETABLE_READ,
    PERMISSIONS.EXAMINATION_READ,
    PERMISSIONS.ANNOUNCEMENT_READ,
    PERMISSIONS.DIVISION_PROGRESS_READ,
  ]),
};

export const VALID_USER_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  "SUPER_ADMIN",
  "MANAGER",
  "STUDENT",
]);
