import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import type {
  AssignmentListFilters,
  CreateAssignmentInput,
} from "../validators/assignment.validator";
import {
  assertCanManageAssignmentForDivisions,
  AuthorizationError,
} from "./authorization.service";
import { canManageDivision, hasAnyManagerAuthority } from "./managerScope.service";

export class AssignmentServiceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = "AssignmentServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function buildManagerAssignmentDivWhere(
  auth: AuthenticatedAcadlyUser
): Prisma.AssignmentDivisionWhereInput | null {
  if (auth.isPlatformAdmin) return {};

  const clauses: Prisma.AssignmentDivisionWhereInput[] = [];
  for (const m of auth.institutionRoles) {
    if (m.role === "SUPER_ADMIN") {
      clauses.push({ institutionId: m.institutionId });
      continue;
    }
    if (m.role !== "MANAGER") continue;
    const profile = auth.managerProfiles.find(
      (p) => p.institutionId === m.institutionId
    );
    if (!profile) continue;
    for (const s of profile.scopes) {
      if (s.scopeType === "INSTITUTION") {
        clauses.push({ institutionId: m.institutionId });
      } else if (s.scopeType === "DEPARTMENT" && s.departmentId) {
        clauses.push({
          institutionId: m.institutionId,
          division: { departmentId: s.departmentId },
        });
      } else if (s.scopeType === "DIVISION" && s.divisionId) {
        clauses.push({
          institutionId: m.institutionId,
          divisionId: s.divisionId,
        });
      }
    }
  }

  return clauses.length > 0 ? { OR: clauses } : null;
}

/**
 * Returns authorised subjects, divisions, and optional existing resource
 * references strictly within the caller's scope for the Create Assignment form.
 */
export async function getAssignmentFormOptions(auth: AuthenticatedAcadlyUser) {
  const prisma = getPrismaClient();

  const divClauses: Prisma.DivisionWhereInput[] = [];
  if (!auth.isPlatformAdmin) {
    for (const m of auth.institutionRoles) {
      if (m.role === "SUPER_ADMIN") {
        divClauses.push({ institutionId: m.institutionId });
        continue;
      }
      if (m.role !== "MANAGER") continue;
      const profile = auth.managerProfiles.find(
        (p) => p.institutionId === m.institutionId
      );
      if (!profile) continue;
      for (const s of profile.scopes) {
        if (s.scopeType === "INSTITUTION") {
          divClauses.push({ institutionId: m.institutionId });
        } else if (s.scopeType === "DEPARTMENT" && s.departmentId) {
          divClauses.push({
            institutionId: m.institutionId,
            departmentId: s.departmentId,
          });
        } else if (s.scopeType === "DIVISION" && s.divisionId) {
          divClauses.push({
            institutionId: m.institutionId,
            id: s.divisionId,
          });
        }
      }
    }

    if (divClauses.length === 0) {
      return { subjects: [], divisions: [], resources: [] };
    }
  }

  const divisions = await prisma.division.findMany({
    where: {
      isActive: true,
      ...(divClauses.length > 0 ? { OR: divClauses } : {}),
    },
    select: {
      id: true,
      institutionId: true,
      departmentId: true,
      name: true,
      academicYear: true,
      department: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ academicYear: "desc" }, { name: "asc" }],
  });

  if (divisions.length === 0) {
    return { subjects: [], divisions: [], resources: [] };
  }

  const instIds = Array.from(new Set(divisions.map((d) => d.institutionId)));
  const deptIds = Array.from(new Set(divisions.map((d) => d.departmentId)));

  const [subjects, resources] = await Promise.all([
    prisma.subject.findMany({
      where: {
        isActive: true,
        institutionId: { in: instIds },
        departmentId: { in: deptIds },
      },
      select: {
        id: true,
        institutionId: true,
        departmentId: true,
        name: true,
        code: true,
        academicYear: true,
      },
      orderBy: [{ academicYear: "desc" }, { code: "asc" }],
    }),
    prisma.resource.findMany({
      where: {
        isArchived: false,
        institutionId: { in: instIds },
        subject: { departmentId: { in: deptIds } },
      },
      select: {
        id: true,
        institutionId: true,
        subjectId: true,
        title: true,
        resourceType: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  return { subjects, divisions, resources };
}

/**
 * Creates a centralised Assignment record (as DRAFT or PUBLISHED) strictly
 * verified against the authenticated Manager's identity and division scope.
 * Never accepts `createdByManagerId` or `institutionId` from the client.
 */
export async function createAssignment(
  auth: AuthenticatedAcadlyUser,
  input: CreateAssignmentInput,
  now: Date = new Date()
) {
  const prisma = getPrismaClient();

  const [subject, divisions] = await Promise.all([
    prisma.subject.findFirst({
      where: { id: input.subjectId, isActive: true },
      select: { id: true, institutionId: true, departmentId: true, code: true },
    }),
    prisma.division.findMany({
      where: { id: { in: input.divisionIds }, isActive: true },
      select: { id: true, institutionId: true, departmentId: true, name: true },
    }),
  ]);

  if (!subject) {
    throw new AssignmentServiceError(
      "INVALID_SUBJECT",
      "Target subject was not found or is inactive.",
      400
    );
  }

  if (divisions.length !== input.divisionIds.length) {
    throw new AssignmentServiceError(
      "INVALID_DIVISION",
      "One or more selected divisions were not found or are inactive.",
      400
    );
  }

  for (const division of divisions) {
    if (
      division.institutionId !== subject.institutionId ||
      division.departmentId !== subject.departmentId
    ) {
      throw new AssignmentServiceError(
        "SCOPE_MISMATCH",
        `Division "${division.name}" does not belong to the subject's department and institution.`,
        400
      );
    }
  }

  // Reuses centralised RBAC + scope enforcement.
  assertCanManageAssignmentForDivisions(auth, subject.institutionId, divisions);

  // Derive creator Manager strictly from server-resolved auth profiles.
  const managerProfile = auth.managerProfiles.find(
    (m) => m.institutionId === subject.institutionId
  );
  if (!managerProfile) {
    throw new AssignmentServiceError(
      "MANAGER_PROFILE_REQUIRED",
      "An active Manager profile in the target institution is required to create assignments.",
      403
    );
  }

  if (input.resourceIds.length > 0) {
    const validResources = await prisma.resource.findMany({
      where: {
        id: { in: input.resourceIds },
        institutionId: subject.institutionId,
        isArchived: false,
      },
      select: { id: true },
    });
    if (validResources.length !== input.resourceIds.length) {
      throw new AssignmentServiceError(
        "INVALID_RESOURCE",
        "One or more referenced attachments were not found or do not belong to this institution.",
        400
      );
    }
  }

  const effectivePublishedAt =
    input.status === "PUBLISHED" ? (input.publishedAt ?? now) : null;

  if (
    input.status === "PUBLISHED" &&
    effectivePublishedAt &&
    input.dueDate.getTime() <= effectivePublishedAt.getTime()
  ) {
    throw new AssignmentServiceError(
      "INVALID_SCHEDULE",
      "Due date must be in the future relative to the publication date.",
      400
    );
  }

  if (input.status === "PUBLISHED" && input.dueDate.getTime() <= now.getTime()) {
    throw new AssignmentServiceError(
      "INVALID_DUE_DATE",
      "Cannot publish an assignment whose due date is already in the past.",
      400
    );
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.assignment.create({
      data: {
        institutionId: subject.institutionId,
        subjectId: subject.id,
        createdByManagerId: managerProfile.managerId,
        title: input.title,
        description: input.description,
        instructions: input.instructions,
        taskType: input.taskType,
        dueDate: input.dueDate,
        status: input.status,
        publishedAt: effectivePublishedAt,
      },
      select: {
        id: true,
        title: true,
        description: true,
        instructions: true,
        taskType: true,
        dueDate: true,
        status: true,
        publishedAt: true,
        createdAt: true,
        subject: { select: { id: true, code: true, name: true } },
      },
    });

    await tx.assignmentDivision.createMany({
      data: divisions.map((div) => ({
        institutionId: subject.institutionId,
        assignmentId: created.id,
        divisionId: div.id,
      })),
    });

    if (input.resourceIds.length > 0) {
      await tx.assignmentAttachment.createMany({
        data: input.resourceIds.map((resourceId) => ({
          institutionId: subject.institutionId,
          assignmentId: created.id,
          resourceId,
        })),
      });
    }

    await tx.activityLog.create({
      data: {
        institutionId: subject.institutionId,
        actorUserId: auth.userId,
        action: input.status === "PUBLISHED" ? "PUBLISH" : "CREATE",
        entityType: "ASSIGNMENT",
        entityId: created.id,
        summary:
          input.status === "PUBLISHED"
            ? `Published assignment "${created.title}".`
            : `Saved draft assignment "${created.title}".`,
        metadata: {
          subjectCode: subject.code,
          divisionCount: divisions.length,
          status: input.status,
        },
      },
    });

    return {
      ...created,
      divisions: divisions.map((d) => ({ id: d.id, name: d.name })),
      attachmentCount: input.resourceIds.length,
    };
  });
}

/**
 * Transitions a DRAFT assignment to PUBLISHED strictly inside the caller's
 * authorised division scope.
 */
export async function publishAssignment(
  auth: AuthenticatedAcadlyUser,
  assignmentId: string,
  now: Date = new Date()
) {
  const prisma = getPrismaClient();

  const existing = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      institutionId: true,
      title: true,
      status: true,
      dueDate: true,
      divisions: {
        select: {
          division: {
            select: { id: true, institutionId: true, departmentId: true, name: true },
          },
        },
      },
    },
  });

  if (!existing) {
    throw new AssignmentServiceError("NOT_FOUND", "Assignment not found.", 404);
  }

  assertCanManageAssignmentForDivisions(
    auth,
    existing.institutionId,
    existing.divisions.map((entry) => entry.division)
  );

  if (existing.status !== "DRAFT") {
    throw new AssignmentServiceError(
      "INVALID_STATUS_TRANSITION",
      `Only draft assignments can be published (current status: ${existing.status}).`,
      400
    );
  }

  if (existing.dueDate.getTime() <= now.getTime()) {
    throw new AssignmentServiceError(
      "INVALID_DUE_DATE",
      "Cannot publish an assignment whose due date is already in the past.",
      400
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.assignment.update({
      where: { id: existing.id },
      data: {
        status: "PUBLISHED",
        publishedAt: now,
      },
      select: {
        id: true,
        title: true,
        description: true,
        instructions: true,
        taskType: true,
        dueDate: true,
        status: true,
        publishedAt: true,
        createdAt: true,
        subject: { select: { id: true, code: true, name: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "PUBLISH",
        entityType: "ASSIGNMENT",
        entityId: existing.id,
        summary: `Published assignment "${existing.title}".`,
      },
    });

    return {
      ...updated,
      divisions: existing.divisions.map((d) => ({
        id: d.division.id,
        name: d.division.name,
      })),
    };
  });
}

/**
 * Lists assignments scoped by role:
 * - Managers / Super Admins see assignments within their authorised divisions.
 * - Students NEVER see DRAFT, CLOSED, or ARCHIVED assignments; requesting
 *   non-PUBLISHED status as a student returns 403 FORBIDDEN.
 */
export async function listAssignments(
  auth: AuthenticatedAcadlyUser,
  filters: AssignmentListFilters
) {
  const prisma = getPrismaClient();
  const isManagerView = hasAnyManagerAuthority(auth);

  if (!isManagerView) {
    // Student visibility guard: drafts/archived assignments are never exposed.
    if (filters.status && filters.status !== "PUBLISHED") {
      throw new AuthorizationError(
        "FORBIDDEN",
        "Students can view published assignments only.",
        403
      );
    }

    if (auth.studentProfiles.length === 0) {
      return [];
    }

    const studentDivClauses: Prisma.AssignmentDivisionWhereInput[] =
      auth.studentProfiles.map((sp) => ({
        institutionId: sp.institutionId,
        divisionId: sp.divisionId,
      }));

    const rows = await prisma.assignment.findMany({
      where: {
        status: "PUBLISHED",
        archivedAt: null,
        divisions: { some: { OR: studentDivClauses } },
        ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      },
      select: {
        id: true,
        title: true,
        description: true,
        instructions: true,
        taskType: true,
        dueDate: true,
        status: true,
        publishedAt: true,
        createdAt: true,
        subject: { select: { id: true, code: true, name: true } },
        divisions: {
          where: { OR: studentDivClauses },
          select: { division: { select: { id: true, name: true } } },
        },
        _count: { select: { attachments: true } },
      },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    });

    return rows.map((row) => ({
      ...row,
      divisions: row.divisions.map((d) => d.division),
      attachmentCount: row._count.attachments,
    }));
  }

  const scopeDivWhere = buildManagerAssignmentDivWhere(auth);
  if (!scopeDivWhere) return [];

  const rows = await prisma.assignment.findMany({
    where: {
      divisions: {
        some: {
          AND: [
            scopeDivWhere,
            ...(filters.divisionId ? [{ divisionId: filters.divisionId }] : []),
          ],
        },
      },
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
    },
    select: {
      id: true,
      institutionId: true,
      title: true,
      description: true,
      instructions: true,
      taskType: true,
      dueDate: true,
      status: true,
      publishedAt: true,
      createdAt: true,
      subject: { select: { id: true, code: true, name: true, departmentId: true } },
      divisions: {
        select: {
          division: {
            select: { id: true, name: true, institutionId: true, departmentId: true },
          },
        },
      },
      _count: { select: { attachments: true } },
    },
    orderBy: [{ createdAt: "desc" }, { dueDate: "asc" }],
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    instructions: row.instructions,
    taskType: row.taskType,
    dueDate: row.dueDate,
    status: row.status,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    subject: {
      id: row.subject.id,
      code: row.subject.code,
      name: row.subject.name,
    },
    divisions: row.divisions
      .filter((d) =>
        canManageDivision(
          auth,
          d.division.institutionId,
          d.division.departmentId,
          d.division.id
        )
      )
      .map((d) => ({ id: d.division.id, name: d.division.name })),
    attachmentCount: row._count.attachments,
  }));
}
