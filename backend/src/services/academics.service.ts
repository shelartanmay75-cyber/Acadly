import { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import type {
  CreateDepartmentInput,
  CreateDivisionInput,
  CreateSubjectInput,
  UpdateDepartmentInput,
  UpdateDivisionInput,
  UpdateSubjectInput,
} from "../validators/academics.validator";
import {
  canManageDepartment,
  canManageDivision,
  canManageInstitution,
  getManagedInstitutionIds,
} from "./managerScope.service";

export class AcademicsServiceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = "AcademicsServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function isInstitutionSuperAdmin(
  auth: AuthenticatedAcadlyUser,
  institutionId: string
): boolean {
  if (auth.isPlatformAdmin) return true;
  return auth.institutionRoles.some(
    (r) => r.institutionId === institutionId && r.role === "SUPER_ADMIN"
  );
}

function buildDepartmentScopeWhere(
  auth: AuthenticatedAcadlyUser
): Prisma.DepartmentWhereInput | null {
  if (auth.isPlatformAdmin) return {};

  const clauses: Prisma.DepartmentWhereInput[] = [];
  for (const m of auth.institutionRoles) {
    if (m.role === "SUPER_ADMIN") {
      clauses.push({ institutionId: m.institutionId });
      continue;
    }
    if (m.role !== "MANAGER") continue;
    const profile = auth.managerProfiles.find((p) => p.institutionId === m.institutionId);
    if (!profile) continue;
    for (const s of profile.scopes) {
      if (s.scopeType === "INSTITUTION") {
        clauses.push({ institutionId: m.institutionId });
      } else if (s.departmentId) {
        clauses.push({ institutionId: m.institutionId, id: s.departmentId });
      }
    }
  }
  return clauses.length > 0 ? { OR: clauses } : null;
}

function buildDivisionScopeWhere(
  auth: AuthenticatedAcadlyUser
): Prisma.DivisionWhereInput | null {
  if (auth.isPlatformAdmin) return {};

  const clauses: Prisma.DivisionWhereInput[] = [];
  for (const m of auth.institutionRoles) {
    if (m.role === "SUPER_ADMIN") {
      clauses.push({ institutionId: m.institutionId });
      continue;
    }
    if (m.role !== "MANAGER") continue;
    const profile = auth.managerProfiles.find((p) => p.institutionId === m.institutionId);
    if (!profile) continue;
    for (const s of profile.scopes) {
      if (s.scopeType === "INSTITUTION") {
        clauses.push({ institutionId: m.institutionId });
      } else if (s.scopeType === "DEPARTMENT" && s.departmentId) {
        clauses.push({ institutionId: m.institutionId, departmentId: s.departmentId });
      } else if (s.scopeType === "DIVISION" && s.divisionId) {
        clauses.push({ institutionId: m.institutionId, id: s.divisionId });
      }
    }
  }
  return clauses.length > 0 ? { OR: clauses } : null;
}

function buildSubjectScopeWhere(
  auth: AuthenticatedAcadlyUser
): Prisma.SubjectWhereInput | null {
  if (auth.isPlatformAdmin) return {};

  const clauses: Prisma.SubjectWhereInput[] = [];
  for (const m of auth.institutionRoles) {
    if (m.role === "SUPER_ADMIN") {
      clauses.push({ institutionId: m.institutionId });
      continue;
    }
    if (m.role !== "MANAGER") continue;
    const profile = auth.managerProfiles.find((p) => p.institutionId === m.institutionId);
    if (!profile) continue;
    for (const s of profile.scopes) {
      if (s.scopeType === "INSTITUTION") {
        clauses.push({ institutionId: m.institutionId });
      } else if (s.departmentId) {
        clauses.push({ institutionId: m.institutionId, departmentId: s.departmentId });
      }
    }
  }
  return clauses.length > 0 ? { OR: clauses } : null;
}

// ============================================================================
// METADATA & PERMISSION CAPABILITIES (UX convenience; backend re-enforces all)
// ============================================================================

export async function getAcademicsMeta(auth: AuthenticatedAcadlyUser) {
  const prisma = getPrismaClient();
  const instIds = auth.isPlatformAdmin ? undefined : getManagedInstitutionIds(auth);

  if (!auth.isPlatformAdmin && (!instIds || instIds.length === 0)) {
    return {
      institutions: [],
      capabilities: {
        canCreateDepartment: false,
        canCreateDivisionOrSubject: false,
      },
    };
  }

  const institutions = await prisma.institution.findMany({
    where: {
      status: "ACTIVE",
      ...(instIds ? { id: { in: instIds } } : {}),
    },
    select: { id: true, code: true, name: true },
    orderBy: { name: "asc" },
  });

  const canCreateDepartment = institutions.some((i) =>
    isInstitutionSuperAdmin(auth, i.id)
  );
  const canCreateDivisionOrSubject =
    auth.isPlatformAdmin ||
    institutions.some(
      (i) =>
        isInstitutionSuperAdmin(auth, i.id) ||
        canManageInstitution(auth, i.id) ||
        auth.managerProfiles.some(
          (m) =>
            m.institutionId === i.id &&
            m.scopes.some((s) => s.scopeType === "DEPARTMENT")
        )
    );

  return {
    institutions,
    capabilities: {
      canCreateDepartment,
      canCreateDivisionOrSubject,
    },
  };
}

// ============================================================================
// DEPARTMENTS
// ============================================================================

export async function listDepartments(auth: AuthenticatedAcadlyUser) {
  const scopeWhere = buildDepartmentScopeWhere(auth);
  if (!scopeWhere) return [];

  const prisma = getPrismaClient();
  const rows = await prisma.department.findMany({
    where: scopeWhere,
    select: {
      id: true,
      institutionId: true,
      name: true,
      code: true,
      description: true,
      isActive: true,
      createdAt: true,
      institution: { select: { id: true, code: true, name: true } },
      _count: {
        select: { divisions: true, subjects: true, students: true },
      },
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  return rows.map((row) => ({
    ...row,
    canEdit: canManageInstitution(auth, row.institutionId),
    canDelete: isInstitutionSuperAdmin(auth, row.institutionId),
    canManageChildren: canManageDepartment(auth, row.institutionId, row.id),
  }));
}

export async function getDepartmentById(
  auth: AuthenticatedAcadlyUser,
  departmentId: string
) {
  const prisma = getPrismaClient();
  const dept = await prisma.department.findUnique({
    where: { id: departmentId },
    select: {
      id: true,
      institutionId: true,
      name: true,
      code: true,
      description: true,
      isActive: true,
      createdAt: true,
      institution: { select: { id: true, code: true, name: true } },
      divisions: {
        select: {
          id: true,
          name: true,
          academicYear: true,
          isActive: true,
          _count: { select: { students: true } },
        },
        orderBy: [{ academicYear: "desc" }, { name: "asc" }],
      },
      subjects: {
        select: {
          id: true,
          name: true,
          code: true,
          academicYear: true,
          isActive: true,
        },
        orderBy: [{ academicYear: "desc" }, { code: "asc" }],
      },
    },
  });

  if (!dept) {
    throw new AcademicsServiceError("NOT_FOUND", "Department not found.", 404);
  }

  const allowedDivs = dept.divisions.filter((d) =>
    canManageDivision(auth, dept.institutionId, dept.id, d.id)
  );
  const hasDeptAccess =
    canManageDepartment(auth, dept.institutionId, dept.id) ||
    allowedDivs.length > 0;

  if (!hasDeptAccess) {
    throw new AcademicsServiceError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to view this department.",
      403
    );
  }

  return {
    ...dept,
    divisions: canManageDepartment(auth, dept.institutionId, dept.id)
      ? dept.divisions
      : allowedDivs,
  };
}

export async function createDepartment(
  auth: AuthenticatedAcadlyUser,
  input: CreateDepartmentInput
) {
  if (!isInstitutionSuperAdmin(auth, input.institutionId)) {
    throw new AcademicsServiceError(
      "FORBIDDEN",
      "Only Super Admins can create departments.",
      403
    );
  }

  const prisma = getPrismaClient();
  const inst = await prisma.institution.findUnique({
    where: { id: input.institutionId },
    select: { id: true, status: true },
  });
  if (!inst || inst.status !== "ACTIVE") {
    throw new AcademicsServiceError(
      "INVALID_INSTITUTION",
      "Institution not found or inactive.",
      404
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const dept = await tx.department.create({
        data: {
          institutionId: input.institutionId,
          name: input.name,
          code: input.code,
          description: input.description,
        },
        select: {
          id: true,
          institutionId: true,
          name: true,
          code: true,
          description: true,
          isActive: true,
          createdAt: true,
          institution: { select: { id: true, code: true, name: true } },
          _count: { select: { divisions: true, subjects: true, students: true } },
        },
      });

      await tx.activityLog.create({
        data: {
          institutionId: input.institutionId,
          actorUserId: auth.userId,
          action: "CREATE",
          entityType: "DEPARTMENT",
          entityId: dept.id,
          summary: `Created department ${dept.code} (${dept.name}).`,
        },
      });

      return dept;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AcademicsServiceError(
        "DUPLICATE_DEPARTMENT",
        "A department with this name or code already exists in the institution.",
        409
      );
    }
    throw error;
  }
}

export async function updateDepartment(
  auth: AuthenticatedAcadlyUser,
  departmentId: string,
  input: UpdateDepartmentInput
) {
  const prisma = getPrismaClient();
  const existing = await prisma.department.findUnique({
    where: { id: departmentId },
    select: { id: true, institutionId: true, code: true },
  });
  if (!existing) {
    throw new AcademicsServiceError("NOT_FOUND", "Department not found.", 404);
  }

  if (!canManageInstitution(auth, existing.institutionId)) {
    throw new AcademicsServiceError(
      "FORBIDDEN",
      "Only institution-level managers or Super Admins can edit department details.",
      403
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.department.update({
        where: { id: existing.id },
        data: input,
        select: {
          id: true,
          institutionId: true,
          name: true,
          code: true,
          description: true,
          isActive: true,
          createdAt: true,
          institution: { select: { id: true, code: true, name: true } },
          _count: { select: { divisions: true, subjects: true, students: true } },
        },
      });

      await tx.activityLog.create({
        data: {
          institutionId: existing.institutionId,
          actorUserId: auth.userId,
          action: "UPDATE",
          entityType: "DEPARTMENT",
          entityId: existing.id,
          summary: `Updated department ${updated.code}.`,
          metadata: { updatedFields: Object.keys(input) },
        },
      });

      return updated;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AcademicsServiceError(
        "DUPLICATE_DEPARTMENT",
        "A department with this name or code already exists in the institution.",
        409
      );
    }
    throw error;
  }
}

export async function deleteDepartment(
  auth: AuthenticatedAcadlyUser,
  departmentId: string
) {
  const prisma = getPrismaClient();
  const existing = await prisma.department.findUnique({
    where: { id: departmentId },
    select: {
      id: true,
      institutionId: true,
      code: true,
      _count: {
        select: {
          divisions: true,
          subjects: true,
          students: true,
          managerScopes: true,
          announcements: true,
        },
      },
    },
  });
  if (!existing) {
    throw new AcademicsServiceError("NOT_FOUND", "Department not found.", 404);
  }

  if (!isInstitutionSuperAdmin(auth, existing.institutionId)) {
    throw new AcademicsServiceError(
      "FORBIDDEN",
      "Only Super Admins can delete departments.",
      403
    );
  }

  const c = existing._count;
  const totalDeps =
    c.divisions + c.subjects + c.students + c.managerScopes + c.announcements;
  if (totalDeps > 0) {
    throw new AcademicsServiceError(
      "HAS_DEPENDENCIES",
      "Cannot delete this department while divisions, subjects, students, scopes, or announcements depend on it. Deactivate it instead.",
      409
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.department.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "DELETE",
        entityType: "DEPARTMENT",
        entityId: existing.id,
        summary: `Deleted empty department ${existing.code}.`,
      },
    });
  });
}

// ============================================================================
// DIVISIONS
// ============================================================================

export async function listDivisions(
  auth: AuthenticatedAcadlyUser,
  departmentId?: string
) {
  const scopeWhere = buildDivisionScopeWhere(auth);
  if (!scopeWhere) return [];

  const prisma = getPrismaClient();
  const rows = await prisma.division.findMany({
    where: {
      AND: [scopeWhere, ...(departmentId ? [{ departmentId }] : [])],
    },
    select: {
      id: true,
      institutionId: true,
      departmentId: true,
      name: true,
      academicYear: true,
      yearOfStudy: true,
      semester: true,
      batchLabel: true,
      isActive: true,
      createdAt: true,
      department: { select: { id: true, code: true, name: true } },
      institution: { select: { id: true, code: true, name: true } },
      _count: {
        select: {
          students: true,
          timetables: true,
          examinations: true,
          assignmentDivisions: true,
        },
      },
    },
    orderBy: [{ academicYear: "desc" }, { name: "asc" }],
  });

  return rows.map((row) => ({
    ...row,
    canEdit: canManageDepartment(auth, row.institutionId, row.departmentId),
    canDelete: canManageInstitution(auth, row.institutionId),
  }));
}

export async function getDivisionById(
  auth: AuthenticatedAcadlyUser,
  divisionId: string
) {
  const prisma = getPrismaClient();
  const div = await prisma.division.findUnique({
    where: { id: divisionId },
    select: {
      id: true,
      institutionId: true,
      departmentId: true,
      name: true,
      academicYear: true,
      yearOfStudy: true,
      semester: true,
      batchLabel: true,
      isActive: true,
      department: { select: { id: true, code: true, name: true } },
      institution: { select: { id: true, code: true, name: true } },
      students: {
        select: {
          id: true,
          rollNumber: true,
          status: true,
          user: { select: { fullName: true, email: true } },
        },
        orderBy: { rollNumber: "asc" },
        take: 100,
      },
      timetables: {
        where: { isActive: true },
        select: { subject: { select: { id: true, code: true, name: true } } },
      },
      examinations: {
        where: { isArchived: false },
        select: { subject: { select: { id: true, code: true, name: true } } },
      },
    },
  });

  if (!div) {
    throw new AcademicsServiceError("NOT_FOUND", "Division not found.", 404);
  }

  if (!canManageDivision(auth, div.institutionId, div.departmentId, div.id)) {
    throw new AcademicsServiceError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to view this division.",
      403
    );
  }

  const subjectMap = new Map<string, { id: string; code: string; name: string }>();
  for (const t of div.timetables) subjectMap.set(t.subject.id, t.subject);
  for (const e of div.examinations) subjectMap.set(e.subject.id, e.subject);

  return {
    id: div.id,
    institutionId: div.institutionId,
    departmentId: div.departmentId,
    name: div.name,
    academicYear: div.academicYear,
    yearOfStudy: div.yearOfStudy,
    semester: div.semester,
    batchLabel: div.batchLabel,
    isActive: div.isActive,
    department: div.department,
    institution: div.institution,
    students: div.students,
    linkedSubjects: Array.from(subjectMap.values()).sort((a, b) =>
      a.code.localeCompare(b.code)
    ),
  };
}

export async function createDivision(
  auth: AuthenticatedAcadlyUser,
  input: CreateDivisionInput
) {
  if (!canManageDepartment(auth, input.institutionId, input.departmentId)) {
    throw new AcademicsServiceError(
      "FORBIDDEN",
      "You are not authorised to create divisions in this department.",
      403
    );
  }

  const prisma = getPrismaClient();
  const dept = await prisma.department.findFirst({
    where: {
      id: input.departmentId,
      institutionId: input.institutionId,
      isActive: true,
    },
    select: { id: true, code: true },
  });
  if (!dept) {
    throw new AcademicsServiceError(
      "INVALID_DEPARTMENT",
      "Department not found, inactive, or does not belong to this institution.",
      400
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const div = await tx.division.create({
        data: {
          institutionId: input.institutionId,
          departmentId: input.departmentId,
          name: input.name,
          academicYear: input.academicYear,
          yearOfStudy: input.yearOfStudy,
          semester: input.semester,
          batchLabel: input.batchLabel,
        },
        select: {
          id: true,
          institutionId: true,
          departmentId: true,
          name: true,
          academicYear: true,
          yearOfStudy: true,
          semester: true,
          batchLabel: true,
          isActive: true,
          createdAt: true,
          department: { select: { id: true, code: true, name: true } },
          institution: { select: { id: true, code: true, name: true } },
          _count: {
            select: {
              students: true,
              timetables: true,
              examinations: true,
              assignmentDivisions: true,
            },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          institutionId: input.institutionId,
          actorUserId: auth.userId,
          action: "CREATE",
          entityType: "DIVISION",
          entityId: div.id,
          summary: `Created division ${dept.code}/${div.name} (${div.academicYear}).`,
        },
      });

      return div;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AcademicsServiceError(
        "DUPLICATE_DIVISION",
        `Division "${input.name}" already exists in this department for academic year "${input.academicYear}".`,
        409
      );
    }
    throw error;
  }
}

export async function updateDivision(
  auth: AuthenticatedAcadlyUser,
  divisionId: string,
  input: UpdateDivisionInput
) {
  const prisma = getPrismaClient();
  const existing = await prisma.division.findUnique({
    where: { id: divisionId },
    select: { id: true, institutionId: true, departmentId: true, name: true },
  });
  if (!existing) {
    throw new AcademicsServiceError("NOT_FOUND", "Division not found.", 404);
  }

  if (!canManageDepartment(auth, existing.institutionId, existing.departmentId)) {
    throw new AcademicsServiceError(
      "FORBIDDEN",
      "You are not authorised to edit this division.",
      403
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.division.update({
        where: { id: existing.id },
        data: input,
        select: {
          id: true,
          institutionId: true,
          departmentId: true,
          name: true,
          academicYear: true,
          yearOfStudy: true,
          semester: true,
          batchLabel: true,
          isActive: true,
          createdAt: true,
          department: { select: { id: true, code: true, name: true } },
          institution: { select: { id: true, code: true, name: true } },
          _count: {
            select: {
              students: true,
              timetables: true,
              examinations: true,
              assignmentDivisions: true,
            },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          institutionId: existing.institutionId,
          actorUserId: auth.userId,
          action: "UPDATE",
          entityType: "DIVISION",
          entityId: existing.id,
          summary: `Updated division ${updated.name}.`,
          metadata: { updatedFields: Object.keys(input) },
        },
      });

      return updated;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AcademicsServiceError(
        "DUPLICATE_DIVISION",
        "A division with this name already exists in the department for that academic year.",
        409
      );
    }
    throw error;
  }
}

export async function deleteDivision(
  auth: AuthenticatedAcadlyUser,
  divisionId: string
) {
  const prisma = getPrismaClient();
  const existing = await prisma.division.findUnique({
    where: { id: divisionId },
    select: {
      id: true,
      institutionId: true,
      name: true,
      _count: {
        select: {
          students: true,
          assignmentDivisions: true,
          resourceDivisions: true,
          timetables: true,
          examinations: true,
          managerScopes: true,
          announcements: true,
        },
      },
    },
  });
  if (!existing) {
    throw new AcademicsServiceError("NOT_FOUND", "Division not found.", 404);
  }

  if (!canManageInstitution(auth, existing.institutionId)) {
    throw new AcademicsServiceError(
      "FORBIDDEN",
      "Only institution-level managers or Super Admins can delete divisions.",
      403
    );
  }

  const c = existing._count;
  const totalDeps =
    c.students +
    c.assignmentDivisions +
    c.resourceDivisions +
    c.timetables +
    c.examinations +
    c.managerScopes +
    c.announcements;

  if (totalDeps > 0) {
    throw new AcademicsServiceError(
      "HAS_DEPENDENCIES",
      "Cannot delete this division while students or academic records depend on it. Deactivate it instead.",
      409
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.division.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "DELETE",
        entityType: "DIVISION",
        entityId: existing.id,
        summary: `Deleted empty division ${existing.name}.`,
      },
    });
  });
}

// ============================================================================
// SUBJECTS
// ============================================================================

export async function listSubjects(
  auth: AuthenticatedAcadlyUser,
  departmentId?: string
) {
  const scopeWhere = buildSubjectScopeWhere(auth);
  if (!scopeWhere) return [];

  const prisma = getPrismaClient();
  const rows = await prisma.subject.findMany({
    where: {
      AND: [scopeWhere, ...(departmentId ? [{ departmentId }] : [])],
    },
    select: {
      id: true,
      institutionId: true,
      departmentId: true,
      name: true,
      code: true,
      academicYear: true,
      yearOfStudy: true,
      semester: true,
      credits: true,
      description: true,
      isActive: true,
      createdAt: true,
      department: { select: { id: true, code: true, name: true } },
      institution: { select: { id: true, code: true, name: true } },
      timetables: {
        where: { isActive: true },
        select: { division: { select: { id: true, name: true } } },
      },
      examinations: {
        where: { isArchived: false },
        select: { division: { select: { id: true, name: true } } },
      },
      _count: {
        select: {
          assignments: true,
          resources: true,
          timetables: true,
          examinations: true,
        },
      },
    },
    orderBy: [{ academicYear: "desc" }, { code: "asc" }],
  });

  return rows.map((row) => {
    const divMap = new Map<string, { id: string; name: string }>();
    for (const t of row.timetables) {
      if (canManageDivision(auth, row.institutionId, row.departmentId, t.division.id)) {
        divMap.set(t.division.id, t.division);
      }
    }
    for (const e of row.examinations) {
      if (canManageDivision(auth, row.institutionId, row.departmentId, e.division.id)) {
        divMap.set(e.division.id, e.division);
      }
    }

    return {
      id: row.id,
      institutionId: row.institutionId,
      departmentId: row.departmentId,
      name: row.name,
      code: row.code,
      academicYear: row.academicYear,
      yearOfStudy: row.yearOfStudy,
      semester: row.semester,
      credits: row.credits !== null ? Number(row.credits) : null,
      description: row.description,
      isActive: row.isActive,
      createdAt: row.createdAt,
      department: row.department,
      institution: row.institution,
      linkedDivisions: Array.from(divMap.values()),
      _count: row._count,
      canEdit: canManageDepartment(auth, row.institutionId, row.departmentId),
      canDelete: canManageDepartment(auth, row.institutionId, row.departmentId),
    };
  });
}

export async function createSubject(
  auth: AuthenticatedAcadlyUser,
  input: CreateSubjectInput
) {
  if (!canManageDepartment(auth, input.institutionId, input.departmentId)) {
    throw new AcademicsServiceError(
      "FORBIDDEN",
      "You are not authorised to create subjects in this department.",
      403
    );
  }

  const prisma = getPrismaClient();
  const dept = await prisma.department.findFirst({
    where: {
      id: input.departmentId,
      institutionId: input.institutionId,
      isActive: true,
    },
    select: { id: true, code: true },
  });
  if (!dept) {
    throw new AcademicsServiceError(
      "INVALID_DEPARTMENT",
      "Department not found, inactive, or does not belong to this institution.",
      400
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const subject = await tx.subject.create({
        data: {
          institutionId: input.institutionId,
          departmentId: input.departmentId,
          name: input.name,
          code: input.code,
          academicYear: input.academicYear,
          yearOfStudy: input.yearOfStudy,
          semester: input.semester,
          credits: input.credits,
          description: input.description,
        },
        select: {
          id: true,
          institutionId: true,
          departmentId: true,
          name: true,
          code: true,
          academicYear: true,
          yearOfStudy: true,
          semester: true,
          credits: true,
          description: true,
          isActive: true,
          createdAt: true,
          department: { select: { id: true, code: true, name: true } },
          institution: { select: { id: true, code: true, name: true } },
        },
      });

      await tx.activityLog.create({
        data: {
          institutionId: input.institutionId,
          actorUserId: auth.userId,
          action: "CREATE",
          entityType: "SUBJECT",
          entityId: subject.id,
          summary: `Created subject ${subject.code} (${subject.name}).`,
        },
      });

      return {
        ...subject,
        credits: subject.credits !== null ? Number(subject.credits) : null,
      };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AcademicsServiceError(
        "DUPLICATE_SUBJECT",
        `Subject code "${input.code}" already exists in this department for academic year "${input.academicYear}".`,
        409
      );
    }
    throw error;
  }
}

export async function updateSubject(
  auth: AuthenticatedAcadlyUser,
  subjectId: string,
  input: UpdateSubjectInput
) {
  const prisma = getPrismaClient();
  const existing = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: { id: true, institutionId: true, departmentId: true, code: true },
  });
  if (!existing) {
    throw new AcademicsServiceError("NOT_FOUND", "Subject not found.", 404);
  }

  if (!canManageDepartment(auth, existing.institutionId, existing.departmentId)) {
    throw new AcademicsServiceError(
      "FORBIDDEN",
      "You are not authorised to edit this subject.",
      403
    );
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.subject.update({
        where: { id: existing.id },
        data: input,
        select: {
          id: true,
          institutionId: true,
          departmentId: true,
          name: true,
          code: true,
          academicYear: true,
          yearOfStudy: true,
          semester: true,
          credits: true,
          description: true,
          isActive: true,
          createdAt: true,
          department: { select: { id: true, code: true, name: true } },
          institution: { select: { id: true, code: true, name: true } },
        },
      });

      await tx.activityLog.create({
        data: {
          institutionId: existing.institutionId,
          actorUserId: auth.userId,
          action: "UPDATE",
          entityType: "SUBJECT",
          entityId: existing.id,
          summary: `Updated subject ${updated.code}.`,
          metadata: { updatedFields: Object.keys(input) },
        },
      });

      return {
        ...updated,
        credits: updated.credits !== null ? Number(updated.credits) : null,
      };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AcademicsServiceError(
        "DUPLICATE_SUBJECT",
        "A subject with this code already exists in the department for that academic year.",
        409
      );
    }
    throw error;
  }
}

export async function deleteSubject(
  auth: AuthenticatedAcadlyUser,
  subjectId: string
) {
  const prisma = getPrismaClient();
  const existing = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: {
      id: true,
      institutionId: true,
      departmentId: true,
      code: true,
      _count: {
        select: {
          assignments: true,
          resources: true,
          timetables: true,
          examinations: true,
        },
      },
    },
  });
  if (!existing) {
    throw new AcademicsServiceError("NOT_FOUND", "Subject not found.", 404);
  }

  if (!canManageDepartment(auth, existing.institutionId, existing.departmentId)) {
    throw new AcademicsServiceError(
      "FORBIDDEN",
      "You are not authorised to delete this subject.",
      403
    );
  }

  const c = existing._count;
  if (c.assignments + c.resources + c.timetables + c.examinations > 0) {
    throw new AcademicsServiceError(
      "HAS_DEPENDENCIES",
      "Cannot delete this subject while assignments, resources, timetables, or examinations reference it. Deactivate it instead.",
      409
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.subject.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "DELETE",
        entityType: "SUBJECT",
        entityId: existing.id,
        summary: `Deleted unused subject ${existing.code}.`,
      },
    });
  });
}
