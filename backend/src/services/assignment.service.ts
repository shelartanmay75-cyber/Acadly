import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import type {
  AssignmentListFilters,
  CreateAssignmentInput,
  UpdateAssignmentInput,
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
  const result = await listAssignmentsPaginated(auth, filters);
  return result.assignments;
}

export async function listAssignmentsPaginated(
  auth: AuthenticatedAcadlyUser,
  filters: AssignmentListFilters
) {
  const prisma = getPrismaClient();
  const isManagerView = hasAnyManagerAuthority(auth);
  const now = new Date();
  const dueSoonCutoff = new Date(now.getTime() + 72 * 60 * 60 * 1000);
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20));

  const deadlineWhere: Prisma.AssignmentWhereInput =
    filters.deadlineStatus === "OVERDUE"
      ? { dueDate: { lt: now } }
      : filters.deadlineStatus === "DUE_SOON"
        ? { dueDate: { gte: now, lte: dueSoonCutoff } }
        : filters.deadlineStatus === "UPCOMING"
          ? { dueDate: { gte: now } }
          : {};

  const searchWhere: Prisma.AssignmentWhereInput = filters.search
    ? { title: { contains: filters.search, mode: "insensitive" } }
    : {};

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
      return {
        assignments: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 },
      };
    }

    const studentDivClauses: Prisma.AssignmentDivisionWhereInput[] =
      auth.studentProfiles.map((sp) => ({
        institutionId: sp.institutionId,
        divisionId: sp.divisionId,
      }));

    const studentWhere: Prisma.AssignmentWhereInput = {
      status: "PUBLISHED",
      archivedAt: null,
      divisions: { some: { OR: studentDivClauses } },
      ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
      ...deadlineWhere,
      ...searchWhere,
    };

    const [total, rows] = await Promise.all([
      prisma.assignment.count({ where: studentWhere }),
      prisma.assignment.findMany({
        where: studentWhere,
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
        orderBy:
          filters.sortBy === "dueDate"
            ? [{ dueDate: filters.sortOrder ?? "asc" }, { createdAt: "desc" }]
            : filters.sortBy === "title"
              ? [{ title: filters.sortOrder ?? "asc" }]
              : [{ dueDate: "asc" }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      assignments: rows.map((row) => ({
        ...row,
        divisions: row.divisions.map((d) => d.division),
        attachmentCount: row._count.attachments,
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      },
    };
  }

  const scopeDivWhere = buildManagerAssignmentDivWhere(auth);
  if (!scopeDivWhere) {
    return {
      assignments: [],
      pagination: { page, pageSize, total: 0, totalPages: 0 },
    };
  }

  const where: Prisma.AssignmentWhereInput = {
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
    ...deadlineWhere,
    ...searchWhere,
  };

  const orderBy: Prisma.AssignmentOrderByWithRelationInput[] =
    filters.sortBy === "dueDate"
      ? [{ dueDate: filters.sortOrder ?? "asc" }, { createdAt: "desc" }]
      : filters.sortBy === "title"
        ? [{ title: filters.sortOrder ?? "asc" }]
        : [{ createdAt: filters.sortOrder ?? "desc" }, { dueDate: "asc" }];

  const [total, rows] = await Promise.all([
    prisma.assignment.count({ where }),
    prisma.assignment.findMany({
      where,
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
        _count: { select: { attachments: true, completions: true } },
      },
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    assignments: rows.map((row) => ({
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
      completionCount: row._count.completions,
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    },
  };
}

/**
 * Updates editable properties of an assignment while preserving its identity,
 * audit trail, and existing student completion history.
 */
export async function updateAssignment(
  auth: AuthenticatedAcadlyUser,
  assignmentId: string,
  input: UpdateAssignmentInput
) {
  const prisma = getPrismaClient();

  const existing = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      institutionId: true,
      subjectId: true,
      title: true,
      status: true,
      dueDate: true,
      publishedAt: true,
      subject: { select: { id: true, institutionId: true, departmentId: true } },
      divisions: {
        select: {
          divisionId: true,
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

  if (existing.status === "ARCHIVED") {
    throw new AssignmentServiceError(
      "ASSIGNMENT_ARCHIVED",
      "Archived assignments cannot be edited.",
      400
    );
  }

  const targetSubjectId = input.subjectId ?? existing.subjectId;
  const targetSubject =
    input.subjectId && input.subjectId !== existing.subjectId
      ? await prisma.subject.findFirst({
          where: {
            id: input.subjectId,
            institutionId: existing.institutionId,
            isActive: true,
          },
          select: { id: true, institutionId: true, departmentId: true },
        })
      : existing.subject;

  if (!targetSubject) {
    throw new AssignmentServiceError(
      "INVALID_SUBJECT",
      "Target subject was not found, is inactive, or does not belong to this institution.",
      400
    );
  }

  const targetDivisionIds =
    input.divisionIds ?? existing.divisions.map((d) => d.divisionId);
  const targetDivisions =
    input.divisionIds
      ? await prisma.division.findMany({
          where: { id: { in: targetDivisionIds }, isActive: true },
          select: { id: true, institutionId: true, departmentId: true, name: true },
        })
      : existing.divisions.map((d) => d.division);

  if (targetDivisions.length !== targetDivisionIds.length) {
    throw new AssignmentServiceError(
      "INVALID_DIVISION",
      "One or more selected divisions were not found or are inactive.",
      400
    );
  }

  for (const division of targetDivisions) {
    if (
      division.institutionId !== targetSubject.institutionId ||
      division.departmentId !== targetSubject.departmentId
    ) {
      throw new AssignmentServiceError(
        "SCOPE_MISMATCH",
        `Division "${division.name}" does not belong to the selected subject's department and institution.`,
        400
      );
    }
  }

  assertCanManageAssignmentForDivisions(
    auth,
    existing.institutionId,
    targetDivisions
  );

  const nextDueDate = input.dueDate ?? existing.dueDate;
  if (
    existing.status === "PUBLISHED" &&
    existing.publishedAt &&
    nextDueDate.getTime() <= existing.publishedAt.getTime()
  ) {
    throw new AssignmentServiceError(
      "INVALID_DUE_DATE",
      "Due date must be later than the assignment's publication date.",
      400
    );
  }

  const existingDivIdSet = new Set(existing.divisions.map((d) => d.divisionId));
  const targetDivIdSet = new Set(targetDivisionIds);
  const divIdsToRemove = existing.divisions
    .map((d) => d.divisionId)
    .filter((id) => !targetDivIdSet.has(id));
  const divIdsToAdd = targetDivisionIds.filter((id) => !existingDivIdSet.has(id));

  return prisma.$transaction(async (tx) => {
    const updated = await tx.assignment.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.instructions !== undefined
          ? { instructions: input.instructions }
          : {}),
        ...(input.taskType !== undefined ? { taskType: input.taskType } : {}),
        ...(input.subjectId !== undefined ? { subjectId: targetSubjectId } : {}),
        ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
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
        _count: { select: { attachments: true, completions: true } },
      },
    });

    if (divIdsToRemove.length > 0) {
      await tx.assignmentDivision.deleteMany({
        where: {
          assignmentId: existing.id,
          divisionId: { in: divIdsToRemove },
        },
      });
    }

    if (divIdsToAdd.length > 0) {
      await tx.assignmentDivision.createMany({
        data: divIdsToAdd.map((divisionId) => ({
          institutionId: existing.institutionId,
          assignmentId: existing.id,
          divisionId,
        })),
      });
    }

    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "UPDATE",
        entityType: "ASSIGNMENT",
        entityId: existing.id,
        summary: `Updated assignment "${updated.title}".`,
        metadata: {
          updatedFields: Object.keys(input),
          ...(input.dueDate
            ? {
                previousDueDate: existing.dueDate.toISOString(),
                newDueDate: input.dueDate.toISOString(),
              }
            : {}),
        },
      },
    });

    return {
      id: updated.id,
      title: updated.title,
      description: updated.description,
      instructions: updated.instructions,
      taskType: updated.taskType,
      dueDate: updated.dueDate,
      status: updated.status,
      publishedAt: updated.publishedAt,
      createdAt: updated.createdAt,
      subject: updated.subject,
      divisions: targetDivisions.map((d) => ({ id: d.id, name: d.name })),
      attachmentCount: updated._count.attachments,
      completionCount: updated._count.completions,
    };
  });
}

/**
 * Explicitly updates an assignment's due date and records both previous and
 * new deadlines in ActivityLog.
 */
export async function updateAssignmentDeadline(
  auth: AuthenticatedAcadlyUser,
  assignmentId: string,
  newDueDate: Date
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
      publishedAt: true,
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
    existing.divisions.map((d) => d.division)
  );

  if (existing.status === "ARCHIVED") {
    throw new AssignmentServiceError(
      "ASSIGNMENT_ARCHIVED",
      "Cannot change the deadline of an archived assignment.",
      400
    );
  }

  if (
    existing.status === "PUBLISHED" &&
    existing.publishedAt &&
    newDueDate.getTime() <= existing.publishedAt.getTime()
  ) {
    throw new AssignmentServiceError(
      "INVALID_DUE_DATE",
      "New due date must be later than the assignment's publication date.",
      400
    );
  }

  const previousDueDate = existing.dueDate;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.assignment.update({
      where: { id: existing.id },
      data: { dueDate: newDueDate },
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
        _count: { select: { attachments: true, completions: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "UPDATE",
        entityType: "ASSIGNMENT",
        entityId: existing.id,
        summary: `Updated deadline for "${existing.title}".`,
        metadata: {
          changeType: "DEADLINE_UPDATE",
          previousDueDate: previousDueDate.toISOString(),
          newDueDate: newDueDate.toISOString(),
        },
      },
    });

    return {
      previousDueDate: previousDueDate.toISOString(),
      newDueDate: newDueDate.toISOString(),
      assignment: {
        id: updated.id,
        title: updated.title,
        description: updated.description,
        instructions: updated.instructions,
        taskType: updated.taskType,
        dueDate: updated.dueDate,
        status: updated.status,
        publishedAt: updated.publishedAt,
        createdAt: updated.createdAt,
        subject: updated.subject,
        divisions: existing.divisions.map((d) => ({
          id: d.division.id,
          name: d.division.name,
        })),
        attachmentCount: updated._count.attachments,
        completionCount: updated._count.completions,
      },
    };
  });
}

/**
 * Archives an assignment so it is excluded from active lists while preserving
 * all student completion records and attachments.
 */
export async function archiveAssignment(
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
    existing.divisions.map((d) => d.division)
  );

  if (existing.status === "ARCHIVED") {
    throw new AssignmentServiceError(
      "ALREADY_ARCHIVED",
      "This assignment is already archived.",
      400
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.assignment.update({
      where: { id: existing.id },
      data: {
        status: "ARCHIVED",
        archivedAt: now,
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
        _count: { select: { attachments: true, completions: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "ARCHIVE",
        entityType: "ASSIGNMENT",
        entityId: existing.id,
        summary: `Archived assignment "${existing.title}".`,
        metadata: {
          previousStatus: existing.status,
          completionRecordsPreserved: updated._count.completions,
        },
      },
    });

    return {
      id: updated.id,
      title: updated.title,
      description: updated.description,
      instructions: updated.instructions,
      taskType: updated.taskType,
      dueDate: updated.dueDate,
      status: updated.status,
      publishedAt: updated.publishedAt,
      createdAt: updated.createdAt,
      subject: updated.subject,
      divisions: existing.divisions.map((d) => ({
        id: d.division.id,
        name: d.division.name,
      })),
      attachmentCount: updated._count.attachments,
      completionCount: updated._count.completions,
    };
  });
}

/**
 * Safeguarded deletion: refuses to delete assignments that have student
 * completion records (directing managers to archive instead).
 */
export async function deleteAssignmentSafely(
  auth: AuthenticatedAcadlyUser,
  assignmentId: string
) {
  const prisma = getPrismaClient();

  const existing = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      institutionId: true,
      title: true,
      status: true,
      divisions: {
        select: {
          division: {
            select: { id: true, institutionId: true, departmentId: true, name: true },
          },
        },
      },
      _count: { select: { completions: true } },
    },
  });

  if (!existing) {
    throw new AssignmentServiceError("NOT_FOUND", "Assignment not found.", 404);
  }

  assertCanManageAssignmentForDivisions(
    auth,
    existing.institutionId,
    existing.divisions.map((d) => d.division)
  );

  if (existing._count.completions > 0) {
    throw new AssignmentServiceError(
      "HAS_STUDENT_ACTIVITY",
      `Cannot delete "${existing.title}" because ${existing._count.completions} student completion record(s) exist. Archive it instead to preserve academic history.`,
      409
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.assignmentAttachment.deleteMany({
      where: { assignmentId: existing.id },
    });
    await tx.assignmentDivision.deleteMany({
      where: { assignmentId: existing.id },
    });
    await tx.assignment.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "DELETE",
        entityType: "ASSIGNMENT",
        entityId: existing.id,
        summary: `Deleted unused assignment "${existing.title}".`,
      },
    });
  });
}
