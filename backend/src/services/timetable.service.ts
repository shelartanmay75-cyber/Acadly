import type { DayOfWeek, Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import {
  formatTimeHHMM,
  type CreateTimetableInput,
  type UpdateTimetableInput,
} from "../validators/timetable.validator";
import { AuthorizationError } from "./authorization.service";
import { canManageDivision, hasAnyManagerAuthority } from "./managerScope.service";

export class TimetableServiceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = "TimetableServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function serializeEntry(row: {
  id: string;
  divisionId: string;
  subjectId: string;
  dayOfWeek: DayOfWeek;
  startTime: Date;
  endTime: Date;
  room: string | null;
  academicYear: string;
  isActive: boolean;
  subject: { id: string; code: string; name: string };
  division: { id: string; name: string; departmentId: string; academicYear: string };
}) {
  return {
    id: row.id,
    divisionId: row.divisionId,
    subjectId: row.subjectId,
    dayOfWeek: row.dayOfWeek,
    startTime: formatTimeHHMM(row.startTime),
    endTime: formatTimeHHMM(row.endTime),
    room: row.room,
    academicYear: row.academicYear,
    isActive: row.isActive,
    subject: row.subject,
    division: row.division,
  };
}

async function assertNoTimeOverlap(params: {
  divisionId: string;
  dayOfWeek: DayOfWeek;
  academicYear: string;
  startTime: Date;
  endTime: Date;
  excludeId?: string;
}): Promise<void> {
  const prisma = getPrismaClient();
  const conflict = await prisma.timetable.findFirst({
    where: {
      divisionId: params.divisionId,
      dayOfWeek: params.dayOfWeek,
      academicYear: params.academicYear,
      isActive: true,
      ...(params.excludeId ? { id: { not: params.excludeId } } : {}),
      startTime: { lt: params.endTime },
      endTime: { gt: params.startTime },
    },
    select: {
      startTime: true,
      endTime: true,
      subject: { select: { code: true, name: true } },
    },
  });

  if (conflict) {
    throw new TimetableServiceError(
      "TIMETABLE_CONFLICT",
      `Overlaps with ${conflict.subject.code} (${formatTimeHHMM(conflict.startTime)}–${formatTimeHHMM(conflict.endTime)}) on ${params.dayOfWeek}.`,
      409
    );
  }
}

export async function getTimetableOptions(auth: AuthenticatedAcadlyUser) {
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
          divClauses.push({ institutionId: m.institutionId, id: s.divisionId });
        }
      }
    }

    if (divClauses.length === 0) {
      return { divisions: [], subjects: [] };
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
    return { divisions: [], subjects: [] };
  }

  const instIds = Array.from(new Set(divisions.map((d) => d.institutionId)));
  const deptIds = Array.from(new Set(divisions.map((d) => d.departmentId)));

  const subjects = await prisma.subject.findMany({
    where: {
      isActive: true,
      institutionId: { in: instIds },
      departmentId: { in: deptIds },
    },
    select: {
      id: true,
      institutionId: true,
      departmentId: true,
      code: true,
      name: true,
      academicYear: true,
    },
    orderBy: [{ academicYear: "desc" }, { code: "asc" }],
  });

  return { divisions, subjects };
}

export async function listTimetableEntries(
  auth: AuthenticatedAcadlyUser,
  filters: { divisionId?: string; academicYear?: string }
) {
  const prisma = getPrismaClient();
  const isManager = hasAnyManagerAuthority(auth);

  if (filters.divisionId) {
    const division = await prisma.division.findUnique({
      where: { id: filters.divisionId },
      select: { id: true, institutionId: true, departmentId: true },
    });
    if (!division) {
      throw new TimetableServiceError("NOT_FOUND", "Division not found.", 404);
    }

    if (isManager) {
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
          "You are not authorised to view the timetable for this division.",
          403
        );
      }
    } else {
      const enrolled = auth.studentProfiles.some(
        (sp) =>
          sp.institutionId === division.institutionId &&
          sp.divisionId === division.id
      );
      if (!enrolled) {
        throw new AuthorizationError(
          "FORBIDDEN_SCOPE",
          "You are not authorised to view another division's timetable.",
          403
        );
      }
    }
  }

  let where: Prisma.TimetableWhereInput = {
    isActive: true,
    ...(filters.divisionId ? { divisionId: filters.divisionId } : {}),
    ...(filters.academicYear ? { academicYear: filters.academicYear } : {}),
  };

  if (!filters.divisionId) {
    if (isManager) {
      if (!auth.isPlatformAdmin) {
        const clauses: Prisma.TimetableWhereInput[] = [];
        for (const m of auth.institutionRoles) {
          if (m.role === "SUPER_ADMIN") {
            clauses.push({ institutionId: m.institutionId });
          } else if (m.role === "MANAGER") {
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
        }
        if (clauses.length === 0) return [];
        where = { ...where, OR: clauses };
      }
    } else {
      if (auth.studentProfiles.length === 0) return [];
      where = {
        ...where,
        OR: auth.studentProfiles.map((sp) => ({
          institutionId: sp.institutionId,
          divisionId: sp.divisionId,
        })),
      };
    }
  }

  const rows = await prisma.timetable.findMany({
    where,
    select: {
      id: true,
      divisionId: true,
      subjectId: true,
      dayOfWeek: true,
      startTime: true,
      endTime: true,
      room: true,
      academicYear: true,
      isActive: true,
      subject: { select: { id: true, code: true, name: true } },
      division: {
        select: { id: true, name: true, departmentId: true, academicYear: true },
      },
    },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });

  return rows.map(serializeEntry);
}

export async function createTimetableEntry(
  auth: AuthenticatedAcadlyUser,
  input: CreateTimetableInput
) {
  const prisma = getPrismaClient();

  const [division, subject] = await Promise.all([
    prisma.division.findFirst({
      where: { id: input.divisionId, isActive: true },
      select: {
        id: true,
        institutionId: true,
        departmentId: true,
        name: true,
        academicYear: true,
      },
    }),
    prisma.subject.findFirst({
      where: { id: input.subjectId, isActive: true },
      select: { id: true, institutionId: true, departmentId: true, code: true },
    }),
  ]);

  if (!division) {
    throw new TimetableServiceError("INVALID_DIVISION", "Division not found or inactive.", 400);
  }
  if (!subject) {
    throw new TimetableServiceError("INVALID_SUBJECT", "Subject not found or inactive.", 400);
  }
  if (
    division.institutionId !== subject.institutionId ||
    division.departmentId !== subject.departmentId
  ) {
    throw new TimetableServiceError(
      "SCOPE_MISMATCH",
      "Subject must belong to the same department and institution as the selected division.",
      400
    );
  }
  if (division.academicYear !== input.academicYear) {
    throw new TimetableServiceError(
      "ACADEMIC_YEAR_MISMATCH",
      `Division "${division.name}" belongs to academic year "${division.academicYear}".`,
      400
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
      "You are not authorised to manage the timetable for this division.",
      403
    );
  }

  await assertNoTimeOverlap({
    divisionId: division.id,
    dayOfWeek: input.dayOfWeek,
    academicYear: input.academicYear,
    startTime: input.startTime,
    endTime: input.endTime,
  });

  const managerProfile = auth.managerProfiles.find(
    (m) => m.institutionId === division.institutionId
  );

  return prisma.$transaction(async (tx) => {
    const created = await tx.timetable.create({
      data: {
        institutionId: division.institutionId,
        divisionId: division.id,
        subjectId: subject.id,
        createdByManagerId: managerProfile?.managerId ?? null,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
        room: input.room,
        academicYear: input.academicYear,
      },
      select: {
        id: true,
        divisionId: true,
        subjectId: true,
        dayOfWeek: true,
        startTime: true,
        endTime: true,
        room: true,
        academicYear: true,
        isActive: true,
        subject: { select: { id: true, code: true, name: true } },
        division: {
          select: { id: true, name: true, departmentId: true, academicYear: true },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        institutionId: division.institutionId,
        actorUserId: auth.userId,
        action: "CREATE",
        entityType: "TIMETABLE",
        entityId: created.id,
        summary: `Added ${subject.code} (${formatTimeHHMM(input.startTime)}–${formatTimeHHMM(input.endTime)}) on ${input.dayOfWeek}.`,
      },
    });

    return serializeEntry(created);
  });
}

export async function updateTimetableEntry(
  auth: AuthenticatedAcadlyUser,
  entryId: string,
  input: UpdateTimetableInput
) {
  const prisma = getPrismaClient();

  const existing = await prisma.timetable.findUnique({
    where: { id: entryId },
    select: {
      id: true,
      institutionId: true,
      divisionId: true,
      subjectId: true,
      dayOfWeek: true,
      startTime: true,
      endTime: true,
      academicYear: true,
      division: {
        select: {
          id: true,
          institutionId: true,
          departmentId: true,
          name: true,
          academicYear: true,
        },
      },
    },
  });

  if (!existing) {
    throw new TimetableServiceError("NOT_FOUND", "Timetable entry not found.", 404);
  }

  if (
    !canManageDivision(
      auth,
      existing.institutionId,
      existing.division.departmentId,
      existing.divisionId
    )
  ) {
    throw new AuthorizationError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to edit this timetable entry.",
      403
    );
  }

  const nextStart = input.startTime ?? existing.startTime;
  const nextEnd = input.endTime ?? existing.endTime;
  const nextDay = input.dayOfWeek ?? existing.dayOfWeek;
  const nextYear = input.academicYear ?? existing.academicYear;

  if (nextYear !== existing.division.academicYear) {
    throw new TimetableServiceError(
      "ACADEMIC_YEAR_MISMATCH",
      `Division "${existing.division.name}" belongs to academic year "${existing.division.academicYear}".`,
      400
    );
  }

  if (nextEnd.getTime() <= nextStart.getTime()) {
    throw new TimetableServiceError(
      "INVALID_TIME_RANGE",
      "End time must be after start time.",
      400
    );
  }

  if (input.subjectId && input.subjectId !== existing.subjectId) {
    const subject = await prisma.subject.findFirst({
      where: {
        id: input.subjectId,
        institutionId: existing.institutionId,
        departmentId: existing.division.departmentId,
        isActive: true,
      },
      select: { id: true },
    });
    if (!subject) {
      throw new TimetableServiceError(
        "INVALID_SUBJECT",
        "Subject must belong to the same department and institution as the division.",
        400
      );
    }
  }

  await assertNoTimeOverlap({
    divisionId: existing.divisionId,
    dayOfWeek: nextDay,
    academicYear: nextYear,
    startTime: nextStart,
    endTime: nextEnd,
    excludeId: existing.id,
  });

  return prisma.$transaction(async (tx) => {
    const updated = await tx.timetable.update({
      where: { id: existing.id },
      data: {
        ...(input.subjectId !== undefined ? { subjectId: input.subjectId } : {}),
        ...(input.dayOfWeek !== undefined ? { dayOfWeek: input.dayOfWeek } : {}),
        ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
        ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
        ...(input.room !== undefined ? { room: input.room } : {}),
        ...(input.academicYear !== undefined
          ? { academicYear: input.academicYear }
          : {}),
      },
      select: {
        id: true,
        divisionId: true,
        subjectId: true,
        dayOfWeek: true,
        startTime: true,
        endTime: true,
        room: true,
        academicYear: true,
        isActive: true,
        subject: { select: { id: true, code: true, name: true } },
        division: {
          select: { id: true, name: true, departmentId: true, academicYear: true },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "UPDATE",
        entityType: "TIMETABLE",
        entityId: existing.id,
        summary: `Updated timetable entry on ${nextDay} (${formatTimeHHMM(nextStart)}–${formatTimeHHMM(nextEnd)}).`,
      },
    });

    return serializeEntry(updated);
  });
}

export async function deleteTimetableEntry(
  auth: AuthenticatedAcadlyUser,
  entryId: string
) {
  const prisma = getPrismaClient();

  const existing = await prisma.timetable.findUnique({
    where: { id: entryId },
    select: {
      id: true,
      institutionId: true,
      divisionId: true,
      dayOfWeek: true,
      division: { select: { departmentId: true } },
    },
  });

  if (!existing) {
    throw new TimetableServiceError("NOT_FOUND", "Timetable entry not found.", 404);
  }

  if (
    !canManageDivision(
      auth,
      existing.institutionId,
      existing.division.departmentId,
      existing.divisionId
    )
  ) {
    throw new AuthorizationError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to delete this timetable entry.",
      403
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.timetable.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "DELETE",
        entityType: "TIMETABLE",
        entityId: existing.id,
        summary: `Removed timetable entry on ${existing.dayOfWeek}.`,
      },
    });
  });
}
