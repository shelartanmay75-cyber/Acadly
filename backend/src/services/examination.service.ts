import { Prisma, type ExaminationType } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import {
  EXAMINATION_TYPE_OPTIONS,
  formatDateYYYYMMDD,
  formatTimeHHMM,
  getExamTypeLabel,
  getStartOfTodayUtc,
  type CreateExaminationInput,
  type ExaminationComputedStatus,
  type ExaminationStatusFilter,
  type UpdateExaminationInput,
} from "../validators/examination.validator";
import { AuthorizationError } from "./authorization.service";
import { canManageDivision, hasAnyManagerAuthority } from "./managerScope.service";

export class ExaminationServiceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = "ExaminationServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

interface RawExaminationRow {
  id: string;
  institutionId: string;
  subjectId: string;
  divisionId: string;
  title: string | null;
  examType: ExaminationType;
  examDate: Date;
  startTime: Date;
  endTime: Date | null;
  venue: string | null;
  instructions: string | null;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  subject: { id: string; code: string; name: string };
  division: {
    id: string;
    name: string;
    departmentId: string;
    academicYear: string;
    department: { id: string; code: string; name: string };
  };
}

const EXAM_SELECT = {
  id: true,
  institutionId: true,
  subjectId: true,
  divisionId: true,
  title: true,
  examType: true,
  examDate: true,
  startTime: true,
  endTime: true,
  venue: true,
  instructions: true,
  isArchived: true,
  createdAt: true,
  updatedAt: true,
  subject: { select: { id: true, code: true, name: true } },
  division: {
    select: {
      id: true,
      name: true,
      departmentId: true,
      academicYear: true,
      department: { select: { id: true, code: true, name: true } },
    },
  },
} as const;

export function computeExaminationStatus(
  examDate: Date,
  isArchived: boolean,
  now: Date = new Date()
): ExaminationComputedStatus {
  if (isArchived) return "CANCELLED";
  const todayUtc = getStartOfTodayUtc(now);
  return examDate.getTime() < todayUtc.getTime() ? "COMPLETED" : "UPCOMING";
}

function serializeExamination(row: RawExaminationRow, now: Date = new Date()) {
  const status = computeExaminationStatus(row.examDate, row.isArchived, now);
  return {
    id: row.id,
    divisionId: row.divisionId,
    subjectId: row.subjectId,
    title: row.title ?? `${row.subject.code} ${getExamTypeLabel(row.examType)}`,
    examType: row.examType,
    examTypeLabel: getExamTypeLabel(row.examType),
    examDate: formatDateYYYYMMDD(row.examDate),
    startTime: formatTimeHHMM(row.startTime),
    endTime: row.endTime ? formatTimeHHMM(row.endTime) : null,
    venue: row.venue,
    instructions: row.instructions,
    isArchived: row.isArchived,
    status,
    subject: row.subject,
    division: row.division,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function assertNoDuplicateOrClash(params: {
  divisionId: string;
  subjectId: string;
  examType: ExaminationType;
  examDate: Date;
  startTime: Date;
  endTime: Date | null;
  excludeId?: string;
}): Promise<void> {
  const prisma = getPrismaClient();

  const existingSameDay = await prisma.examination.findMany({
    where: {
      divisionId: params.divisionId,
      examDate: params.examDate,
      isArchived: false,
      ...(params.excludeId ? { id: { not: params.excludeId } } : {}),
    },
    select: {
      id: true,
      subjectId: true,
      examType: true,
      startTime: true,
      endTime: true,
      title: true,
      subject: { select: { code: true } },
    },
  });

  const newStart = params.startTime.getTime();
  const newEnd = params.endTime ? params.endTime.getTime() : null;

  for (const row of existingSameDay) {
    const existingStart = row.startTime.getTime();
    const existingEnd = row.endTime ? row.endTime.getTime() : null;

    if (
      row.subjectId === params.subjectId &&
      row.examType === params.examType &&
      existingStart === newStart
    ) {
      throw new ExaminationServiceError(
        "DUPLICATE_EXAMINATION",
        `An examination for ${row.subject.code} (${getExamTypeLabel(row.examType)}) is already scheduled at ${formatTimeHHMM(row.startTime)} on ${formatDateYYYYMMDD(params.examDate)}.`,
        409
      );
    }

    const overlaps =
      newEnd !== null && existingEnd !== null
        ? existingStart < newEnd && existingEnd > newStart
        : newEnd !== null
          ? existingStart >= newStart && existingStart < newEnd
          : existingEnd !== null
            ? newStart >= existingStart && newStart < existingEnd
            : existingStart === newStart;

    if (overlaps) {
      const label = row.title ?? row.subject.code;
      const range = row.endTime
        ? `${formatTimeHHMM(row.startTime)}–${formatTimeHHMM(row.endTime)}`
        : formatTimeHHMM(row.startTime);
      throw new ExaminationServiceError(
        "EXAMINATION_CONFLICT",
        `Schedule conflicts with "${label}" (${range}) for this division on ${formatDateYYYYMMDD(params.examDate)}.`,
        409
      );
    }
  }
}

export async function getExaminationOptions(auth: AuthenticatedAcadlyUser) {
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
      return {
        divisions: [],
        subjects: [],
        examTypes: EXAMINATION_TYPE_OPTIONS,
      };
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
    return {
      divisions: [],
      subjects: [],
      examTypes: EXAMINATION_TYPE_OPTIONS,
    };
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

  return {
    divisions,
    subjects,
    examTypes: EXAMINATION_TYPE_OPTIONS,
  };
}

export async function listExaminations(
  auth: AuthenticatedAcadlyUser,
  filters: {
    divisionId?: string;
    subjectId?: string;
    examType?: ExaminationType;
    status?: ExaminationStatusFilter;
    fromDate?: Date;
    toDate?: Date;
    search?: string;
    sortOrder?: "asc" | "desc";
    page?: number;
    pageSize?: number;
  },
  now: Date = new Date()
) {
  const result = await listExaminationsPaginated(auth, filters, now);
  return result.examinations;
}

export async function listExaminationsPaginated(
  auth: AuthenticatedAcadlyUser,
  filters: {
    divisionId?: string;
    subjectId?: string;
    examType?: ExaminationType;
    status?: ExaminationStatusFilter;
    fromDate?: Date;
    toDate?: Date;
    search?: string;
    sortOrder?: "asc" | "desc";
    page?: number;
    pageSize?: number;
  },
  now: Date = new Date()
) {
  const prisma = getPrismaClient();
  const isManager = hasAnyManagerAuthority(auth);
  const todayUtc = getStartOfTodayUtc(now);
  const statusFilter: ExaminationStatusFilter = filters.status ?? "ALL";
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 50));

  if (filters.divisionId) {
    const division = await prisma.division.findUnique({
      where: { id: filters.divisionId },
      select: { id: true, institutionId: true, departmentId: true },
    });
    if (!division) {
      throw new ExaminationServiceError("NOT_FOUND", "Division not found.", 404);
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
          "You are not authorised to view examinations for this division.",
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
          "You are not authorised to view another division's examinations.",
          403
        );
      }
    }
  }

  let where: Prisma.ExaminationWhereInput = {
    ...(filters.divisionId ? { divisionId: filters.divisionId } : {}),
    ...(filters.subjectId ? { subjectId: filters.subjectId } : {}),
    ...(filters.examType ? { examType: filters.examType } : {}),
  };

  if (filters.search) {
    where.AND = [
      {
        OR: [
          { title: { contains: filters.search, mode: "insensitive" } },
          { subject: { code: { contains: filters.search, mode: "insensitive" } } },
          { subject: { name: { contains: filters.search, mode: "insensitive" } } },
        ],
      },
    ];
  }

  if (filters.fromDate || filters.toDate) {
    where.examDate = {
      ...(filters.fromDate ? { gte: filters.fromDate } : {}),
      ...(filters.toDate ? { lte: filters.toDate } : {}),
    };
  }

  if (!isManager) {
    // Students cannot inspect cancelled/archived records via manager listing.
    where.isArchived = false;
    if (statusFilter === "CANCELLED") {
      return {
        examinations: [],
        pagination: { page, pageSize, total: 0, totalPages: 0 },
      };
    }
    if (statusFilter === "UPCOMING") {
      where.examDate = {
        ...(typeof where.examDate === "object" && where.examDate !== null
          ? where.examDate
          : {}),
        gte: todayUtc,
      };
    } else if (statusFilter === "COMPLETED") {
      where.examDate = {
        ...(typeof where.examDate === "object" && where.examDate !== null
          ? where.examDate
          : {}),
        lt: todayUtc,
      };
    }
  } else {
    if (statusFilter === "CANCELLED") {
      where.isArchived = true;
    } else if (statusFilter === "UPCOMING") {
      where.isArchived = false;
      where.examDate = {
        ...(typeof where.examDate === "object" && where.examDate !== null
          ? where.examDate
          : {}),
        gte: todayUtc,
      };
    } else if (statusFilter === "COMPLETED") {
      where.isArchived = false;
      where.examDate = {
        ...(typeof where.examDate === "object" && where.examDate !== null
          ? where.examDate
          : {}),
        lt: todayUtc,
      };
    }
  }

  if (!filters.divisionId) {
    if (isManager) {
      if (!auth.isPlatformAdmin) {
        const clauses: Prisma.ExaminationWhereInput[] = [];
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
        if (clauses.length === 0) {
          return {
            examinations: [],
            pagination: { page, pageSize, total: 0, totalPages: 0 },
          };
        }
        where = { ...where, OR: clauses };
      }
    } else {
      if (auth.studentProfiles.length === 0) {
        return {
          examinations: [],
          pagination: { page, pageSize, total: 0, totalPages: 0 },
        };
      }
      where = {
        ...where,
        OR: auth.studentProfiles.map((sp) => ({
          institutionId: sp.institutionId,
          divisionId: sp.divisionId,
        })),
      };
    }
  }

  const sortOrder: Prisma.SortOrder =
    filters.sortOrder ??
    (statusFilter === "COMPLETED" || statusFilter === "CANCELLED"
      ? "desc"
      : "asc");

  const [total, rows] = await Promise.all([
    prisma.examination.count({ where }),
    prisma.examination.findMany({
      where,
      select: EXAM_SELECT,
      orderBy: [{ examDate: sortOrder }, { startTime: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    examinations: (rows as unknown as RawExaminationRow[]).map((row) =>
      serializeExamination(row, now)
    ),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    },
  };
}

export async function getExaminationById(
  auth: AuthenticatedAcadlyUser,
  examId: string
) {
  const prisma = getPrismaClient();
  const row = (await prisma.examination.findUnique({
    where: { id: examId },
    select: EXAM_SELECT,
  })) as unknown as RawExaminationRow | null;

  if (!row) {
    throw new ExaminationServiceError("NOT_FOUND", "Examination not found.", 404);
  }

  const isManager = hasAnyManagerAuthority(auth);
  if (isManager) {
    if (
      !canManageDivision(
        auth,
        row.institutionId,
        row.division.departmentId,
        row.divisionId
      )
    ) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "You are not authorised to view this examination.",
        403
      );
    }
  } else {
    const enrolled = auth.studentProfiles.some(
      (sp) =>
        sp.institutionId === row.institutionId && sp.divisionId === row.divisionId
    );
    if (!enrolled || row.isArchived) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "You are not authorised to view this examination.",
        403
      );
    }
  }

  return serializeExamination(row);
}

export async function createExamination(
  auth: AuthenticatedAcadlyUser,
  input: CreateExaminationInput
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
    throw new ExaminationServiceError(
      "INVALID_DIVISION",
      "Division not found or inactive.",
      400
    );
  }
  if (!subject) {
    throw new ExaminationServiceError(
      "INVALID_SUBJECT",
      "Subject not found or inactive.",
      400
    );
  }
  if (
    division.institutionId !== subject.institutionId ||
    division.departmentId !== subject.departmentId
  ) {
    throw new ExaminationServiceError(
      "SCOPE_MISMATCH",
      "Subject must belong to the same department and institution as the selected division.",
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
      "You are not authorised to schedule examinations for this division.",
      403
    );
  }

  await assertNoDuplicateOrClash({
    divisionId: division.id,
    subjectId: subject.id,
    examType: input.examType,
    examDate: input.examDate,
    startTime: input.startTime,
    endTime: input.endTime ?? null,
  });

  const managerProfile = auth.managerProfiles.find(
    (m) => m.institutionId === division.institutionId
  );

  try {
    return await prisma.$transaction(async (tx) => {
      const created = (await tx.examination.create({
        data: {
          institutionId: division.institutionId,
          divisionId: division.id,
          subjectId: subject.id,
          createdByManagerId: managerProfile?.managerId ?? null,
          title: input.title,
          examType: input.examType,
          examDate: input.examDate,
          startTime: input.startTime,
          endTime: input.endTime ?? null,
          venue: input.venue ?? null,
          instructions: input.instructions ?? null,
        },
        select: EXAM_SELECT,
      })) as unknown as RawExaminationRow;

      await tx.activityLog.create({
        data: {
          institutionId: division.institutionId,
          actorUserId: auth.userId,
          action: "CREATE",
          entityType: "EXAMINATION",
          entityId: created.id,
          summary: `Scheduled ${input.title} (${subject.code}) on ${formatDateYYYYMMDD(input.examDate)} at ${formatTimeHHMM(input.startTime)}.`,
        },
      });

      return serializeExamination(created);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ExaminationServiceError(
        "DUPLICATE_EXAMINATION",
        "An identical examination already exists for this division, subject, date, and start time.",
        409
      );
    }
    throw error;
  }
}

export async function updateExamination(
  auth: AuthenticatedAcadlyUser,
  examId: string,
  input: UpdateExaminationInput
) {
  const prisma = getPrismaClient();

  const existing = await prisma.examination.findUnique({
    where: { id: examId },
    select: {
      id: true,
      institutionId: true,
      divisionId: true,
      subjectId: true,
      title: true,
      examType: true,
      examDate: true,
      startTime: true,
      endTime: true,
      isArchived: true,
      division: { select: { id: true, institutionId: true, departmentId: true } },
    },
  });

  if (!existing) {
    throw new ExaminationServiceError("NOT_FOUND", "Examination not found.", 404);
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
      "You are not authorised to edit this examination.",
      403
    );
  }

  const nextSubjectId = input.subjectId ?? existing.subjectId;
  const nextExamType = input.examType ?? existing.examType;
  const nextDate = input.examDate ?? existing.examDate;
  const nextStart = input.startTime ?? existing.startTime;
  const nextEnd =
    input.endTime !== undefined ? input.endTime : existing.endTime;

  if (nextEnd && nextEnd.getTime() <= nextStart.getTime()) {
    throw new ExaminationServiceError(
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
      throw new ExaminationServiceError(
        "INVALID_SUBJECT",
        "Subject must belong to the same department and institution as the division.",
        400
      );
    }
  }

  if (!existing.isArchived) {
    await assertNoDuplicateOrClash({
      divisionId: existing.divisionId,
      subjectId: nextSubjectId,
      examType: nextExamType,
      examDate: nextDate,
      startTime: nextStart,
      endTime: nextEnd,
      excludeId: existing.id,
    });
  }

  const isRescheduled =
    nextDate.getTime() !== existing.examDate.getTime() ||
    nextStart.getTime() !== existing.startTime.getTime();

  try {
    return await prisma.$transaction(async (tx) => {
      const updated = (await tx.examination.update({
        where: { id: existing.id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.examType !== undefined ? { examType: input.examType } : {}),
          ...(input.subjectId !== undefined ? { subjectId: input.subjectId } : {}),
          ...(input.examDate !== undefined ? { examDate: input.examDate } : {}),
          ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
          ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
          ...(input.venue !== undefined ? { venue: input.venue } : {}),
          ...(input.instructions !== undefined
            ? { instructions: input.instructions }
            : {}),
        },
        select: EXAM_SELECT,
      })) as unknown as RawExaminationRow;

      await tx.activityLog.create({
        data: {
          institutionId: existing.institutionId,
          actorUserId: auth.userId,
          action: "UPDATE",
          entityType: "EXAMINATION",
          entityId: existing.id,
          summary: isRescheduled
            ? `Rescheduled examination to ${formatDateYYYYMMDD(nextDate)} at ${formatTimeHHMM(nextStart)}.`
            : `Updated examination details for "${updated.title ?? existing.title ?? "Examination"}".`,
        },
      });

      return serializeExamination(updated);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ExaminationServiceError(
        "DUPLICATE_EXAMINATION",
        "Another examination already occupies that subject, type, date, and start time.",
        409
      );
    }
    throw error;
  }
}

export async function cancelExamination(
  auth: AuthenticatedAcadlyUser,
  examId: string
) {
  const prisma = getPrismaClient();

  const existing = await prisma.examination.findUnique({
    where: { id: examId },
    select: {
      id: true,
      institutionId: true,
      divisionId: true,
      title: true,
      isArchived: true,
      division: { select: { departmentId: true } },
    },
  });

  if (!existing) {
    throw new ExaminationServiceError("NOT_FOUND", "Examination not found.", 404);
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
      "You are not authorised to cancel this examination.",
      403
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = (await tx.examination.update({
      where: { id: existing.id },
      data: { isArchived: true },
      select: EXAM_SELECT,
    })) as unknown as RawExaminationRow;

    if (!existing.isArchived) {
      await tx.activityLog.create({
        data: {
          institutionId: existing.institutionId,
          actorUserId: auth.userId,
          action: "ARCHIVE",
          entityType: "EXAMINATION",
          entityId: existing.id,
          summary: `Cancelled examination "${existing.title ?? "Examination"}".`,
        },
      });
    }

    return serializeExamination(updated);
  });
}

export async function restoreExamination(
  auth: AuthenticatedAcadlyUser,
  examId: string
) {
  const prisma = getPrismaClient();

  const existing = await prisma.examination.findUnique({
    where: { id: examId },
    select: {
      id: true,
      institutionId: true,
      divisionId: true,
      subjectId: true,
      title: true,
      examType: true,
      examDate: true,
      startTime: true,
      endTime: true,
      isArchived: true,
      division: { select: { departmentId: true } },
    },
  });

  if (!existing) {
    throw new ExaminationServiceError("NOT_FOUND", "Examination not found.", 404);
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
      "You are not authorised to restore this examination.",
      403
    );
  }

  if (existing.isArchived) {
    await assertNoDuplicateOrClash({
      divisionId: existing.divisionId,
      subjectId: existing.subjectId,
      examType: existing.examType,
      examDate: existing.examDate,
      startTime: existing.startTime,
      endTime: existing.endTime,
      excludeId: existing.id,
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = (await tx.examination.update({
      where: { id: existing.id },
      data: { isArchived: false },
      select: EXAM_SELECT,
    })) as unknown as RawExaminationRow;

    if (existing.isArchived) {
      await tx.activityLog.create({
        data: {
          institutionId: existing.institutionId,
          actorUserId: auth.userId,
          action: "STATUS_CHANGE",
          entityType: "EXAMINATION",
          entityId: existing.id,
          summary: `Restored examination "${existing.title ?? "Examination"}".`,
        },
      });
    }

    return serializeExamination(updated);
  });
}

export async function deleteExamination(
  auth: AuthenticatedAcadlyUser,
  examId: string
) {
  const prisma = getPrismaClient();

  const existing = await prisma.examination.findUnique({
    where: { id: examId },
    select: {
      id: true,
      institutionId: true,
      divisionId: true,
      title: true,
      examDate: true,
      isArchived: true,
      division: { select: { departmentId: true } },
    },
  });

  if (!existing) {
    throw new ExaminationServiceError("NOT_FOUND", "Examination not found.", 404);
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
      "You are not authorised to delete this examination.",
      403
    );
  }

  const status = computeExaminationStatus(existing.examDate, existing.isArchived);
  if (status === "COMPLETED") {
    throw new ExaminationServiceError(
      "CANNOT_DELETE_COMPLETED",
      "Completed examinations cannot be permanently deleted. Cancel/archive the record instead to preserve academic history.",
      409
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.examination.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "DELETE",
        entityType: "EXAMINATION",
        entityId: existing.id,
        summary: `Deleted examination "${existing.title ?? "Examination"}" scheduled on ${formatDateYYYYMMDD(existing.examDate)}.`,
      },
    });
  });
}
