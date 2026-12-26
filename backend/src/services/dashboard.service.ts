import type { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import type {
  DashboardAnnouncementItem,
  DashboardDeadlineItem,
  DeadlineUrgency,
  ManagerDashboardResponse,
} from "../types/dashboard.types";

const DUE_SOON_WINDOW_MS = 72 * 60 * 60 * 1000; // 72 hours
const MAX_PREVIEW_LENGTH = 140;
const MAX_UPCOMING_DEADLINES = 6;
const MAX_OVERDUE_DEADLINES = 4;
const MAX_ANNOUNCEMENTS = 5;

interface DerivedScopeFilters {
  hasScope: boolean;
  isPlatformWide: boolean;
  scopeLabel: string;
  institutionIds: Set<string>;
  departmentIds: Set<string>;
  divisionIds: Set<string>;
  studentWhere: Prisma.StudentWhereInput;
  divisionWhere: Prisma.DivisionWhereInput;
  assignmentDivisionWhere: Prisma.AssignmentDivisionWhereInput;
  examinationWhere: Prisma.ExaminationWhereInput;
  announcementWhere: Prisma.AnnouncementWhereInput;
}

function getStartOfTodayUtc(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

function truncatePreview(content: string): string {
  const collapsed = content.replace(/\s+/g, " ").trim();
  if (collapsed.length <= MAX_PREVIEW_LENGTH) {
    return collapsed;
  }
  return `${collapsed.slice(0, MAX_PREVIEW_LENGTH - 1).trimEnd()}…`;
}

function buildScopeLabel(
  isPlatformWide: boolean,
  fullInstitutions: number,
  departments: number,
  divisions: number
): string {
  if (isPlatformWide) {
    return "Platform-wide";
  }
  const parts: string[] = [];
  if (fullInstitutions > 0) {
    parts.push(
      fullInstitutions === 1
        ? "1 institution"
        : `${fullInstitutions} institutions`
    );
  }
  if (departments > 0) {
    parts.push(departments === 1 ? "1 department" : `${departments} departments`);
  }
  if (divisions > 0) {
    parts.push(divisions === 1 ? "1 division" : `${divisions} divisions`);
  }
  return parts.length > 0 ? parts.join(", ") : "No assigned scope";
}

/**
 * Derives Prisma query filters strictly from the verified `req.auth` identity.
 * Never trusts institution, department, or division IDs sent by the client.
 */
function buildManagerScopeFilters(
  auth: AuthenticatedAcadlyUser
): DerivedScopeFilters {
  const institutionIds = new Set<string>();
  const departmentIds = new Set<string>();
  const divisionIds = new Set<string>();

  if (auth.isPlatformAdmin) {
    return {
      hasScope: true,
      isPlatformWide: true,
      scopeLabel: "Platform-wide",
      institutionIds,
      departmentIds,
      divisionIds,
      studentWhere: {},
      divisionWhere: {},
      assignmentDivisionWhere: {},
      examinationWhere: {},
      announcementWhere: {},
    };
  }

  const studentClauses: Prisma.StudentWhereInput[] = [];
  const divisionClauses: Prisma.DivisionWhereInput[] = [];
  const assignmentDivisionClauses: Prisma.AssignmentDivisionWhereInput[] = [];
  const examClauses: Prisma.ExaminationWhereInput[] = [];
  const announcementClauses: Prisma.AnnouncementWhereInput[] = [];

  let fullInstitutionCount = 0;
  let departmentScopeCount = 0;
  let divisionScopeCount = 0;

  for (const membership of auth.institutionRoles) {
    const instId = membership.institutionId;

    if (membership.role === "SUPER_ADMIN") {
      fullInstitutionCount += 1;
      institutionIds.add(instId);
      studentClauses.push({ institutionId: instId });
      divisionClauses.push({ institutionId: instId });
      assignmentDivisionClauses.push({ institutionId: instId });
      examClauses.push({ institutionId: instId });
      announcementClauses.push({ institutionId: instId });
      continue;
    }

    if (membership.role !== "MANAGER") {
      continue;
    }

    const profile = auth.managerProfiles.find((m) => m.institutionId === instId);
    if (!profile) {
      continue;
    }

    for (const scope of profile.scopes) {
      if (scope.scopeType === "INSTITUTION") {
        fullInstitutionCount += 1;
        institutionIds.add(instId);
        studentClauses.push({ institutionId: instId });
        divisionClauses.push({ institutionId: instId });
        assignmentDivisionClauses.push({ institutionId: instId });
        examClauses.push({ institutionId: instId });
        announcementClauses.push({ institutionId: instId });
      } else if (scope.scopeType === "DEPARTMENT" && scope.departmentId) {
        departmentScopeCount += 1;
        institutionIds.add(instId);
        departmentIds.add(scope.departmentId);
        studentClauses.push({
          institutionId: instId,
          departmentId: scope.departmentId,
        });
        divisionClauses.push({
          institutionId: instId,
          departmentId: scope.departmentId,
        });
        assignmentDivisionClauses.push({
          institutionId: instId,
          division: { departmentId: scope.departmentId },
        });
        examClauses.push({
          institutionId: instId,
          division: { departmentId: scope.departmentId },
        });
        announcementClauses.push({
          institutionId: instId,
          OR: [
            { scope: "INSTITUTION" },
            { scope: "DEPARTMENT", departmentId: scope.departmentId },
            {
              scope: "DIVISION",
              division: { departmentId: scope.departmentId },
            },
          ],
        });
      } else if (scope.scopeType === "DIVISION" && scope.divisionId) {
        divisionScopeCount += 1;
        institutionIds.add(instId);
        divisionIds.add(scope.divisionId);
        if (scope.departmentId) {
          departmentIds.add(scope.departmentId);
        }
        studentClauses.push({
          institutionId: instId,
          divisionId: scope.divisionId,
        });
        divisionClauses.push({
          institutionId: instId,
          id: scope.divisionId,
        });
        assignmentDivisionClauses.push({
          institutionId: instId,
          divisionId: scope.divisionId,
        });
        examClauses.push({
          institutionId: instId,
          divisionId: scope.divisionId,
        });
        announcementClauses.push({
          institutionId: instId,
          OR: [
            { scope: "INSTITUTION" },
            ...(scope.departmentId
              ? [{ scope: "DEPARTMENT" as const, departmentId: scope.departmentId }]
              : []),
            { scope: "DIVISION", divisionId: scope.divisionId },
          ],
        });
      }
    }
  }

  const hasScope = studentClauses.length > 0;
  return {
    hasScope,
    isPlatformWide: false,
    scopeLabel: buildScopeLabel(
      false,
      fullInstitutionCount,
      departmentScopeCount,
      divisionScopeCount
    ),
    institutionIds,
    departmentIds,
    divisionIds,
    studentWhere: hasScope ? { OR: studentClauses } : { id: { in: [] } },
    divisionWhere: hasScope ? { OR: divisionClauses } : { id: { in: [] } },
    assignmentDivisionWhere: hasScope
      ? { OR: assignmentDivisionClauses }
      : { id: { in: [] } },
    examinationWhere: hasScope ? { OR: examClauses } : { id: { in: [] } },
    announcementWhere: hasScope
      ? { OR: announcementClauses }
      : { id: { in: [] } },
  };
}

function getDeadlineUrgency(dueDate: Date, now: Date): DeadlineUrgency {
  if (dueDate.getTime() < now.getTime()) {
    return "Overdue";
  }
  if (dueDate.getTime() - now.getTime() <= DUE_SOON_WINDOW_MS) {
    return "Due Soon";
  }
  return "Scheduled";
}

function buildAnnouncementTargetLabel(announcement: {
  scope: "INSTITUTION" | "DEPARTMENT" | "DIVISION";
  institution: { code: string };
  department: { code: string } | null;
  division: { name: string; department: { code: string } } | null;
}): string {
  if (announcement.scope === "INSTITUTION") {
    return `${announcement.institution.code} • All`;
  }
  if (announcement.scope === "DEPARTMENT") {
    return announcement.department
      ? `${announcement.department.code} Dept`
      : `${announcement.institution.code} Dept`;
  }
  if (announcement.division) {
    return `${announcement.division.department.code} • ${announcement.division.name}`;
  }
  return "Division";
}

/**
 * Fetches live Manager Dashboard metrics, upcoming & overdue deadlines, and
 * recent announcements strictly bounded to the caller's authorised scope.
 *
 * Counting rules:
 * - Total Students: `Student.status === "ACTIVE"` within authorised scope.
 * - Active Assignments: `Assignment.status === "PUBLISHED"`, `archivedAt === null`,
 *   targeting at least one division in scope.
 * - Pending Completions: `AssignmentCompletion.status === "PENDING"` where parent
 *   assignment is `PUBLISHED` & unarchived, and student is `ACTIVE` & in scope.
 * - Upcoming Examinations: `Examination.isArchived === false` and
 *   `examDate >= start of today (UTC)` within scope.
 */
export async function getManagerDashboardData(
  auth: AuthenticatedAcadlyUser,
  now: Date = new Date()
): Promise<ManagerDashboardResponse> {
  const scope = buildManagerScopeFilters(auth);

  if (!scope.hasScope) {
    return {
      stats: {
        totalStudents: 0,
        activeAssignments: 0,
        pendingCompletions: 0,
        upcomingExaminations: 0,
      },
      deadlines: {
        upcoming: [],
        overdue: [],
      },
      announcements: [],
      overview: {
        scopeLabel: scope.scopeLabel,
        activeInstitutions: 0,
        activeDivisions: 0,
        lastUpdatedAt: now.toISOString(),
      },
    };
  }

  const prisma = getPrismaClient();
  const startOfTodayUtc = getStartOfTodayUtc(now);

  const activeAssignmentWhere: Prisma.AssignmentWhereInput = {
    status: "PUBLISHED",
    archivedAt: null,
    divisions: {
      some: scope.assignmentDivisionWhere,
    },
  };

  const assignmentSelect = {
    id: true,
    title: true,
    taskType: true,
    dueDate: true,
    subject: {
      select: { id: true, name: true, code: true },
    },
    divisions: {
      where: scope.assignmentDivisionWhere,
      select: {
        division: {
          select: { id: true, name: true },
        },
      },
    },
  } satisfies Prisma.AssignmentSelect;

  const [
    totalStudents,
    activeAssignments,
    pendingCompletions,
    upcomingExaminations,
    activeDivisions,
    activeInstitutions,
    upcomingRows,
    overdueRows,
    announcementRows,
  ] = await Promise.all([
    prisma.student.count({
      where: {
        status: "ACTIVE",
        ...scope.studentWhere,
      },
    }),
    prisma.assignment.count({
      where: activeAssignmentWhere,
    }),
    prisma.assignmentCompletion.count({
      where: {
        status: "PENDING",
        assignment: activeAssignmentWhere,
        student: {
          status: "ACTIVE",
          ...scope.studentWhere,
        },
      },
    }),
    prisma.examination.count({
      where: {
        isArchived: false,
        examDate: { gte: startOfTodayUtc },
        ...scope.examinationWhere,
      },
    }),
    prisma.division.count({
      where: {
        isActive: true,
        ...scope.divisionWhere,
      },
    }),
    scope.isPlatformWide
      ? prisma.institution.count({ where: { status: "ACTIVE" } })
      : Promise.resolve(scope.institutionIds.size),
    prisma.assignment.findMany({
      where: {
        ...activeAssignmentWhere,
        dueDate: { gte: now },
      },
      select: assignmentSelect,
      orderBy: { dueDate: "asc" },
      take: MAX_UPCOMING_DEADLINES,
    }),
    prisma.assignment.findMany({
      where: {
        ...activeAssignmentWhere,
        dueDate: { lt: now },
      },
      select: assignmentSelect,
      orderBy: { dueDate: "asc" },
      take: MAX_OVERDUE_DEADLINES,
    }),
    prisma.announcement.findMany({
      where: {
        status: "PUBLISHED",
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        AND: [scope.announcementWhere],
      },
      select: {
        id: true,
        title: true,
        content: true,
        scope: true,
        publishedAt: true,
        createdAt: true,
        institution: { select: { code: true } },
        department: { select: { code: true } },
        division: {
          select: {
            name: true,
            department: { select: { code: true } },
          },
        },
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: MAX_ANNOUNCEMENTS,
    }),
  ]);

  const displayedAssignmentIds = [
    ...upcomingRows.map((a) => a.id),
    ...overdueRows.map((a) => a.id),
  ];

  const pendingCountsMap = new Map<string, number>();
  if (displayedAssignmentIds.length > 0) {
    const grouped = await prisma.assignmentCompletion.groupBy({
      by: ["assignmentId"],
      where: {
        assignmentId: { in: displayedAssignmentIds },
        status: "PENDING",
        student: {
          status: "ACTIVE",
          ...scope.studentWhere,
        },
      },
      _count: { _all: true },
    });

    for (const row of grouped) {
      pendingCountsMap.set(row.assignmentId, row._count._all);
    }
  }

  const mapDeadline = (
    row: (typeof upcomingRows)[number]
  ): DashboardDeadlineItem => ({
    id: row.id,
    title: row.title,
    taskType: row.taskType,
    subject: row.subject,
    divisions: row.divisions.map((entry) => entry.division),
    dueDate: row.dueDate.toISOString(),
    pendingCompletions: pendingCountsMap.get(row.id) ?? 0,
    status: getDeadlineUrgency(row.dueDate, now),
  });

  const announcements: DashboardAnnouncementItem[] = announcementRows.map(
    (row) => ({
      id: row.id,
      title: row.title,
      preview: truncatePreview(row.content),
      publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
      scope: row.scope,
      targetLabel: buildAnnouncementTargetLabel(row),
    })
  );

  return {
    stats: {
      totalStudents,
      activeAssignments,
      pendingCompletions,
      upcomingExaminations,
    },
    deadlines: {
      upcoming: upcomingRows.map(mapDeadline),
      overdue: overdueRows.map(mapDeadline),
    },
    announcements,
    overview: {
      scopeLabel: scope.scopeLabel,
      activeInstitutions,
      activeDivisions,
      lastUpdatedAt: now.toISOString(),
    },
  };
}
