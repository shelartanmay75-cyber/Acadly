import { Prisma } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import {
  type ImportedStudentSummary,
  type PreRegisterStudentInput,
  type RejectedStudentRow,
  REQUIRED_STUDENT_CSV_COLUMNS,
  type StudentImportResult,
  type StudentListFilters,
  type UpdateStudentInput,
} from "../types/student.types";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import { CsvParseError, parseCsv } from "../utils/csv.util";
import {
  isValidAcademicYear,
  isValidEmail,
  normalizeEmail,
  parseAdmissionYear,
  parseRegistrationStatus,
} from "../validators/student.validator";
import {
  canAccessInstitutionAsManager,
  canManageDivision,
  getManagedInstitutionIds,
} from "./managerScope.service";

export class StudentServiceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    code: string,
    message: string,
    statusCode: number,
    details?: unknown
  ) {
    super(message);
    this.name = "StudentServiceError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

interface ResolvedCsvRow {
  rowNumber: number;
  fullName: string;
  email: string;
  rollNumber: string;
  enrollmentNumber?: string;
  admissionYear?: number;
  academicYear: string;
  status: "PENDING" | "INACTIVE";
  institutionId: string;
  institutionCode: string;
  departmentId: string;
  departmentCode: string;
  divisionId: string;
  divisionName: string;
}

function emailMatchesInstitutionDomain(
  email: string,
  emailDomain: string | null
): boolean {
  if (!emailDomain || !emailDomain.trim()) {
    return true;
  }
  const normalizedDomain = emailDomain.trim().toLowerCase().replace(/^@/, "");
  return email.endsWith(`@${normalizedDomain}`);
}

/**
 * Registers a single pre-registered student inside a database transaction.
 * Verifies hierarchy integrity and manager scope before creating records.
 */
export async function preRegisterStudent(
  auth: AuthenticatedAcadlyUser,
  input: PreRegisterStudentInput
): Promise<ImportedStudentSummary> {
  const prisma = getPrismaClient();

  if (!canAccessInstitutionAsManager(auth, input.institutionId)) {
    throw new StudentServiceError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to register students for this institution.",
      403
    );
  }

  const [institution, department, division] = await Promise.all([
    prisma.institution.findUnique({
      where: { id: input.institutionId },
      select: { id: true, code: true, status: true, emailDomain: true },
    }),
    prisma.department.findFirst({
      where: {
        id: input.departmentId,
        institutionId: input.institutionId,
        isActive: true,
      },
      select: { id: true, code: true },
    }),
    prisma.division.findFirst({
      where: {
        id: input.divisionId,
        institutionId: input.institutionId,
        departmentId: input.departmentId,
        isActive: true,
      },
      select: { id: true, name: true, academicYear: true },
    }),
  ]);

  if (!institution || institution.status !== "ACTIVE") {
    throw new StudentServiceError(
      "INVALID_INSTITUTION",
      "Target institution was not found or is not active.",
      404
    );
  }

  if (!department) {
    throw new StudentServiceError(
      "INVALID_DEPARTMENT",
      "Target department was not found, is inactive, or does not belong to this institution.",
      400
    );
  }

  if (!division) {
    throw new StudentServiceError(
      "INVALID_DIVISION",
      "Target division was not found, is inactive, or does not belong to this department and institution.",
      400
    );
  }

  if (division.academicYear !== input.academicYear) {
    throw new StudentServiceError(
      "ACADEMIC_YEAR_MISMATCH",
      `Division "${division.name}" belongs to academic year "${division.academicYear}", not "${input.academicYear}".`,
      400
    );
  }

  if (!canManageDivision(auth, institution.id, department.id, division.id)) {
    throw new StudentServiceError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to register students in this department or division.",
      403
    );
  }

  if (!emailMatchesInstitutionDomain(input.email, institution.emailDomain)) {
    throw new StudentServiceError(
      "INVALID_EMAIL_DOMAIN",
      `Email must belong to the institution domain "@${institution.emailDomain}".`,
      400
    );
  }

  const [existingUser, existingRoll, existingEnrollment] = await Promise.all([
    prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    }),
    prisma.student.findUnique({
      where: {
        divisionId_rollNumber: {
          divisionId: division.id,
          rollNumber: input.rollNumber,
        },
      },
      select: { id: true },
    }),
    input.enrollmentNumber
      ? prisma.student.findFirst({
          where: {
            institutionId: institution.id,
            enrollmentNumber: input.enrollmentNumber,
          },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  if (existingUser) {
    throw new StudentServiceError(
      "DUPLICATE_EMAIL",
      `An account or student registration with email "${input.email}" already exists.`,
      409
    );
  }

  if (existingRoll) {
    throw new StudentServiceError(
      "DUPLICATE_ROLL_NUMBER",
      `Roll number "${input.rollNumber}" is already registered in division "${division.name}".`,
      409
    );
  }

  if (existingEnrollment) {
    throw new StudentServiceError(
      "DUPLICATE_ENROLLMENT_NUMBER",
      `Enrollment number "${input.enrollmentNumber}" is already registered in this institution.`,
      409
    );
  }

  const registrationStatus = input.status ?? "PENDING";

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: input.fullName,
          email: input.email,
          accountStatus:
            registrationStatus === "INACTIVE" ? "DEACTIVATED" : "PENDING",
          authProvider: "GOOGLE",
          authProviderId: null,
        },
        select: { id: true },
      });

      await tx.userInstitutionRole.create({
        data: {
          userId: user.id,
          institutionId: institution.id,
          role: "STUDENT",
          status: registrationStatus === "INACTIVE" ? "REVOKED" : "ACTIVE",
          assignedById: auth.userId,
        },
      });

      const student = await tx.student.create({
        data: {
          userId: user.id,
          institutionId: institution.id,
          departmentId: department.id,
          divisionId: division.id,
          rollNumber: input.rollNumber,
          enrollmentNumber: input.enrollmentNumber,
          admissionYear: input.admissionYear,
          currentAcademicYear: input.academicYear,
          status: registrationStatus,
        },
        select: { id: true, status: true },
      });

      await tx.activityLog.create({
        data: {
          institutionId: institution.id,
          actorUserId: auth.userId,
          action: "CREATE",
          entityType: "STUDENT",
          entityId: student.id,
          summary: `Pre-registered student ${input.rollNumber} in ${department.code}/${division.name}.`,
          metadata: {
            academicYear: input.academicYear,
            status: registrationStatus,
          },
        },
      });

      return {
        studentId: student.id,
        userId: user.id,
        fullName: input.fullName,
        email: input.email,
        rollNumber: input.rollNumber,
        institutionCode: institution.code,
        departmentCode: department.code,
        divisionName: division.name,
        academicYear: input.academicYear,
        status: student.status,
      };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new StudentServiceError(
        "DUPLICATE_REGISTRATION",
        "A student with the same email, roll number, or enrollment number already exists.",
        409
      );
    }
    throw error;
  }
}

/**
 * Validates and imports pre-registered students from a CSV payload.
 * Valid rows are written atomically inside a single database transaction while
 * invalid/duplicate/out-of-scope rows are rejected with detailed error messages.
 */
export async function importStudentsFromCsv(
  auth: AuthenticatedAcadlyUser,
  rawCsv: string,
  options: {
    defaultInstitutionId?: string;
    dryRun?: boolean;
  } = {}
): Promise<StudentImportResult> {
  let parsed;
  try {
    parsed = parseCsv(rawCsv, { maxRows: 1000 });
  } catch (error) {
    throw new StudentServiceError(
      "INVALID_CSV",
      error instanceof CsvParseError
        ? error.message
        : "Unable to parse the uploaded CSV file.",
      400
    );
  }

  const missingColumns = REQUIRED_STUDENT_CSV_COLUMNS.filter(
    (col) => !parsed.headers.includes(col)
  );
  if (missingColumns.length > 0) {
    throw new StudentServiceError(
      "MISSING_CSV_COLUMNS",
      `CSV is missing required column(s): ${missingColumns.join(", ")}.`,
      400,
      {
        missingColumns,
        requiredColumns: REQUIRED_STUDENT_CSV_COLUMNS,
      }
    );
  }

  if (parsed.rows.length === 0) {
    throw new StudentServiceError(
      "EMPTY_CSV",
      "CSV contains a header row but no student records to import.",
      400
    );
  }

  const prisma = getPrismaClient();

  if (
    options.defaultInstitutionId &&
    !canAccessInstitutionAsManager(auth, options.defaultInstitutionId)
  ) {
    throw new StudentServiceError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to import students for the specified institution.",
      403
    );
  }

  const managedInstitutionIds = auth.isPlatformAdmin
    ? undefined
    : getManagedInstitutionIds(auth);

  if (
    !auth.isPlatformAdmin &&
    (!managedInstitutionIds || managedInstitutionIds.length === 0)
  ) {
    throw new StudentServiceError(
      "FORBIDDEN_SCOPE",
      "You do not have manager access to any institution.",
      403
    );
  }

  const institutions = await prisma.institution.findMany({
    where: {
      status: "ACTIVE",
      ...(managedInstitutionIds ? { id: { in: managedInstitutionIds } } : {}),
    },
    select: {
      id: true,
      code: true,
      name: true,
      emailDomain: true,
    },
  });

  const institutionById = new Map(institutions.map((i) => [i.id, i]));
  const institutionByCode = new Map(
    institutions.map((i) => [i.code.trim().toLowerCase(), i])
  );

  const defaultInstitution = options.defaultInstitutionId
    ? institutionById.get(options.defaultInstitutionId)
    : institutions.length === 1
      ? institutions[0]
      : undefined;

  if (options.defaultInstitutionId && !defaultInstitution) {
    throw new StudentServiceError(
      "INVALID_INSTITUTION",
      "Target institution was not found, is inactive, or is outside your authorised scope.",
      404
    );
  }

  const institutionIdsToLoad = institutions.map((i) => i.id);
  const [departments, divisions] = await Promise.all([
    prisma.department.findMany({
      where: {
        institutionId: { in: institutionIdsToLoad },
        isActive: true,
      },
      select: { id: true, institutionId: true, code: true, name: true },
    }),
    prisma.division.findMany({
      where: {
        institutionId: { in: institutionIdsToLoad },
        isActive: true,
      },
      select: {
        id: true,
        institutionId: true,
        departmentId: true,
        name: true,
        academicYear: true,
      },
    }),
  ]);

  const deptByInstAndKey = new Map<string, (typeof departments)[number]>();
  for (const dept of departments) {
    deptByInstAndKey.set(
      `${dept.institutionId}::${dept.code.trim().toLowerCase()}`,
      dept
    );
    deptByInstAndKey.set(
      `${dept.institutionId}::${dept.name.trim().toLowerCase()}`,
      dept
    );
  }

  const divByDeptNameYear = new Map<string, (typeof divisions)[number]>();
  for (const div of divisions) {
    divByDeptNameYear.set(
      `${div.departmentId}::${div.name.trim().toLowerCase()}::${div.academicYear.trim().toLowerCase()}`,
      div
    );
  }

  // First pass: validate syntax, references, scope, and in-CSV duplicates.
  const seenEmails = new Map<string, number>();
  const seenRolls = new Map<string, number>();
  const seenEnrollments = new Map<string, number>();
  const candidates: ResolvedCsvRow[] = [];
  const rejected: RejectedStudentRow[] = [];

  for (const row of parsed.rows) {
    const errors: string[] = [];
    const v = row.values;

    const fullName = v.full_name ?? "";
    const emailRaw = v.email ?? "";
    const email = normalizeEmail(emailRaw);
    const rollNumber = v.roll_number ?? "";
    const deptValue = v.department ?? "";
    const divValue = v.division ?? "";
    const academicYear = v.academic_year ?? "";
    const institutionValue = v.institution ?? "";
    const enrollmentNumber = v.enrollment_number?.trim() || undefined;

    if (fullName.length < 2 || fullName.length > 120) {
      errors.push("full_name must be between 2 and 120 characters.");
    }

    if (!isValidEmail(email)) {
      errors.push(`Invalid email format: "${emailRaw}".`);
    }

    if (rollNumber.length < 1 || rollNumber.length > 40) {
      errors.push("roll_number is required and must be at most 40 characters.");
    }

    if (!deptValue) {
      errors.push("department is required.");
    }

    if (!divValue) {
      errors.push("division is required.");
    }

    if (!isValidAcademicYear(academicYear)) {
      errors.push(
        `Invalid academic_year "${academicYear}". Expected format like 2026-2027.`
      );
    }

    if (enrollmentNumber && enrollmentNumber.length > 60) {
      errors.push("enrollment_number must be at most 60 characters.");
    }

    const admissionParsed = parseAdmissionYear(v.admission_year);
    if (admissionParsed.error) {
      errors.push(admissionParsed.error);
    }

    const statusParsed = parseRegistrationStatus(v.registration_status);
    if (statusParsed.error) {
      errors.push(statusParsed.error);
    }

    // Resolve institution (strictly within authorised scope).
    let institution = defaultInstitution;
    if (institutionValue) {
      institution = institutionByCode.get(institutionValue.trim().toLowerCase());
      if (!institution) {
        errors.push(
          `Institution "${institutionValue}" was not found or is outside your authorised scope.`
        );
      }
    } else if (!institution) {
      errors.push(
        "institution column (or institutionId query parameter) is required because you manage multiple institutions."
      );
    }

    if (
      institution &&
      isValidEmail(email) &&
      !emailMatchesInstitutionDomain(email, institution.emailDomain)
    ) {
      errors.push(
        `Email "${email}" does not match institution domain "@${institution.emailDomain}".`
      );
    }

    // Resolve department and division inside the resolved institution.
    const department =
      institution && deptValue
        ? deptByInstAndKey.get(
            `${institution.id}::${deptValue.trim().toLowerCase()}`
          )
        : undefined;

    if (institution && deptValue && !department) {
      errors.push(
        `Department "${deptValue}" was not found or is inactive in institution "${institution.code}".`
      );
    }

    const division =
      department && divValue && academicYear
        ? divByDeptNameYear.get(
            `${department.id}::${divValue.trim().toLowerCase()}::${academicYear.trim().toLowerCase()}`
          )
        : undefined;

    if (department && divValue && isValidAcademicYear(academicYear) && !division) {
      errors.push(
        `Division "${divValue}" for academic year "${academicYear}" was not found in department "${department.code}".`
      );
    }

    // Enforce manager department/division scope.
    if (institution && department && division) {
      if (!canManageDivision(auth, institution.id, department.id, division.id)) {
        errors.push(
          `You are not authorised to register students in ${department.code}/${division.name}.`
        );
      }
    }

    // Within-CSV duplicate checks.
    if (isValidEmail(email)) {
      const priorRow = seenEmails.get(email);
      if (priorRow !== undefined) {
        errors.push(
          `Duplicate email "${email}" in CSV (already seen at row ${priorRow}).`
        );
      } else {
        seenEmails.set(email, row.rowNumber);
      }
    }

    if (division && rollNumber) {
      const rollKey = `${division.id}::${rollNumber.trim().toLowerCase()}`;
      const priorRow = seenRolls.get(rollKey);
      if (priorRow !== undefined) {
        errors.push(
          `Duplicate roll number "${rollNumber}" in CSV for division "${division.name}" (already seen at row ${priorRow}).`
        );
      } else {
        seenRolls.set(rollKey, row.rowNumber);
      }
    }

    if (institution && enrollmentNumber) {
      const enrollKey = `${institution.id}::${enrollmentNumber.trim().toLowerCase()}`;
      const priorRow = seenEnrollments.get(enrollKey);
      if (priorRow !== undefined) {
        errors.push(
          `Duplicate enrollment_number "${enrollmentNumber}" in CSV (already seen at row ${priorRow}).`
        );
      } else {
        seenEnrollments.set(enrollKey, row.rowNumber);
      }
    }

    if (errors.length > 0 || !institution || !department || !division || !statusParsed.value) {
      rejected.push({
        rowNumber: row.rowNumber,
        email: email || undefined,
        rollNumber: rollNumber || undefined,
        errors,
      });
      continue;
    }

    candidates.push({
      rowNumber: row.rowNumber,
      fullName,
      email,
      rollNumber,
      enrollmentNumber,
      admissionYear: admissionParsed.value,
      academicYear,
      status: statusParsed.value,
      institutionId: institution.id,
      institutionCode: institution.code,
      departmentId: department.id,
      departmentCode: department.code,
      divisionId: division.id,
      divisionName: division.name,
    });
  }

  // Second pass: check existing database duplicates in bulk.
  const candidateEmails = candidates.map((c) => c.email);
  const candidateDivIds = Array.from(new Set(candidates.map((c) => c.divisionId)));
  const candidateEnrollments = candidates
    .map((c) => c.enrollmentNumber)
    .filter((e): e is string => Boolean(e));

  const [existingUsers, existingStudentsByDiv, existingStudentsByEnroll] =
    candidates.length > 0
      ? await Promise.all([
          prisma.user.findMany({
            where: { email: { in: candidateEmails } },
            select: { email: true },
          }),
          prisma.student.findMany({
            where: { divisionId: { in: candidateDivIds } },
            select: { divisionId: true, rollNumber: true },
          }),
          candidateEnrollments.length > 0
            ? prisma.student.findMany({
                where: {
                  institutionId: { in: institutionIdsToLoad },
                  enrollmentNumber: { in: candidateEnrollments },
                },
                select: { institutionId: true, enrollmentNumber: true },
              })
            : Promise.resolve([]),
        ])
      : [[], [], []];

  const existingEmailSet = new Set(
    existingUsers.map((u) => normalizeEmail(u.email))
  );
  const existingRollSet = new Set(
    existingStudentsByDiv.map(
      (s) => `${s.divisionId}::${s.rollNumber.trim().toLowerCase()}`
    )
  );
  const existingEnrollSet = new Set(
    existingStudentsByEnroll
      .filter((s) => Boolean(s.enrollmentNumber))
      .map(
        (s) =>
          `${s.institutionId}::${(s.enrollmentNumber ?? "").trim().toLowerCase()}`
      )
  );

  const validToImport: ResolvedCsvRow[] = [];
  for (const row of candidates) {
    const dbErrors: string[] = [];
    if (existingEmailSet.has(row.email)) {
      dbErrors.push(`Email "${row.email}" is already registered in Acadly.`);
    }
    if (
      existingRollSet.has(
        `${row.divisionId}::${row.rollNumber.trim().toLowerCase()}`
      )
    ) {
      dbErrors.push(
        `Roll number "${row.rollNumber}" is already registered in division "${row.divisionName}".`
      );
    }
    if (
      row.enrollmentNumber &&
      existingEnrollSet.has(
        `${row.institutionId}::${row.enrollmentNumber.trim().toLowerCase()}`
      )
    ) {
      dbErrors.push(
        `Enrollment number "${row.enrollmentNumber}" is already registered in institution "${row.institutionCode}".`
      );
    }

    if (dbErrors.length > 0) {
      rejected.push({
        rowNumber: row.rowNumber,
        email: row.email,
        rollNumber: row.rollNumber,
        errors: dbErrors,
      });
    } else {
      validToImport.push(row);
    }
  }

  rejected.sort((a, b) => a.rowNumber - b.rowNumber);

  const dryRun = Boolean(options.dryRun);
  if (dryRun || validToImport.length === 0) {
    return {
      summary: {
        totalRows: parsed.rows.length,
        importedCount: dryRun ? validToImport.length : 0,
        rejectedCount: rejected.length,
        dryRun,
      },
      imported: [],
      rejected,
    };
  }

  // Persist all valid rows atomically in a single transaction.
  const imported: ImportedStudentSummary[] = [];

  try {
    await prisma.$transaction(async (tx) => {
      const countsByInstitution = new Map<string, number>();

      for (const row of validToImport) {
        const user = await tx.user.create({
          data: {
            fullName: row.fullName,
            email: row.email,
            accountStatus:
              row.status === "INACTIVE" ? "DEACTIVATED" : "PENDING",
            authProvider: "GOOGLE",
            authProviderId: null,
          },
          select: { id: true },
        });

        await tx.userInstitutionRole.create({
          data: {
            userId: user.id,
            institutionId: row.institutionId,
            role: "STUDENT",
            status: row.status === "INACTIVE" ? "REVOKED" : "ACTIVE",
            assignedById: auth.userId,
          },
        });

        const student = await tx.student.create({
          data: {
            userId: user.id,
            institutionId: row.institutionId,
            departmentId: row.departmentId,
            divisionId: row.divisionId,
            rollNumber: row.rollNumber,
            enrollmentNumber: row.enrollmentNumber,
            admissionYear: row.admissionYear,
            currentAcademicYear: row.academicYear,
            status: row.status,
          },
          select: { id: true, status: true },
        });

        countsByInstitution.set(
          row.institutionId,
          (countsByInstitution.get(row.institutionId) ?? 0) + 1
        );

        imported.push({
          rowNumber: row.rowNumber,
          studentId: student.id,
          userId: user.id,
          fullName: row.fullName,
          email: row.email,
          rollNumber: row.rollNumber,
          institutionCode: row.institutionCode,
          departmentCode: row.departmentCode,
          divisionName: row.divisionName,
          academicYear: row.academicYear,
          status: student.status,
        });
      }

      for (const [institutionId, count] of countsByInstitution.entries()) {
        await tx.activityLog.create({
          data: {
            institutionId,
            actorUserId: auth.userId,
            action: "IMPORT",
            entityType: "STUDENT",
            entityId: institutionId,
            summary: `CSV import registered ${count} student(s).`,
            metadata: {
              importedCount: count,
              rejectedCount: rejected.length,
              totalRows: parsed.rows.length,
            },
          },
        });
      }
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new StudentServiceError(
        "DUPLICATE_REGISTRATION",
        "One or more records conflicted with an existing registration during import. No records were saved.",
        409
      );
    }
    throw error;
  }

  return {
    summary: {
      totalRows: parsed.rows.length,
      importedCount: imported.length,
      rejectedCount: rejected.length,
      dryRun: false,
    },
    imported,
    rejected,
  };
}

/**
 * Lists pre-registered/enrolled students strictly within the authenticated
 * manager's authorised institution, department, and division scope with
 * server-side search and pagination.
 */
export async function listStudentsInScope(
  auth: AuthenticatedAcadlyUser,
  filters: StudentListFilters
) {
  const prisma = getPrismaClient();

  if (
    filters.institutionId &&
    !canAccessInstitutionAsManager(auth, filters.institutionId)
  ) {
    throw new StudentServiceError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to view students for this institution.",
      403
    );
  }

  const scopeClauses: Prisma.StudentWhereInput[] = [];
  if (!auth.isPlatformAdmin) {
    for (const membership of auth.institutionRoles) {
      if (membership.role === "SUPER_ADMIN") {
        scopeClauses.push({ institutionId: membership.institutionId });
      } else if (membership.role === "MANAGER") {
        const manager = auth.managerProfiles.find(
          (m) => m.institutionId === membership.institutionId
        );
        if (!manager) continue;
        for (const scope of manager.scopes) {
          if (scope.scopeType === "INSTITUTION") {
            scopeClauses.push({ institutionId: membership.institutionId });
          } else if (scope.scopeType === "DEPARTMENT" && scope.departmentId) {
            scopeClauses.push({
              institutionId: membership.institutionId,
              departmentId: scope.departmentId,
            });
          } else if (scope.scopeType === "DIVISION" && scope.divisionId) {
            scopeClauses.push({
              institutionId: membership.institutionId,
              divisionId: scope.divisionId,
            });
          }
        }
      }
    }

    if (scopeClauses.length === 0) {
      return {
        students: [],
        pagination: {
          page: filters.page,
          pageSize: filters.pageSize,
          totalCount: 0,
          totalPages: 0,
        },
      };
    }
  }

  const andClauses: Prisma.StudentWhereInput[] = [];
  if (scopeClauses.length > 0) {
    andClauses.push({ OR: scopeClauses });
  }
  if (filters.search) {
    andClauses.push({
      OR: [
        { rollNumber: { contains: filters.search, mode: "insensitive" } },
        {
          user: {
            fullName: { contains: filters.search, mode: "insensitive" },
          },
        },
        {
          user: {
            email: { contains: filters.search, mode: "insensitive" },
          },
        },
      ],
    });
  }

  const where: Prisma.StudentWhereInput = {
    ...(andClauses.length > 0 ? { AND: andClauses } : {}),
    ...(filters.institutionId ? { institutionId: filters.institutionId } : {}),
    ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    ...(filters.divisionId ? { divisionId: filters.divisionId } : {}),
    ...(filters.academicYear
      ? { currentAcademicYear: filters.academicYear }
      : {}),
    ...(filters.status ? { status: filters.status } : {}),
  };

  const skip = (filters.page - 1) * filters.pageSize;

  const [students, totalCount] = await Promise.all([
    prisma.student.findMany({
      where,
      select: {
        id: true,
        rollNumber: true,
        enrollmentNumber: true,
        admissionYear: true,
        currentAcademicYear: true,
        status: true,
        enrolledAt: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatarUrl: true,
            accountStatus: true,
          },
        },
        institution: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
        department: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
        division: {
          select: {
            id: true,
            name: true,
            academicYear: true,
          },
        },
      },
      orderBy:
        filters.sortBy === "fullName"
          ? [{ user: { fullName: filters.sortOrder ?? "asc" } }, { rollNumber: "asc" }]
          : filters.sortBy === "rollNumber"
            ? [{ rollNumber: filters.sortOrder ?? "asc" }]
            : filters.sortBy === "createdAt"
              ? [{ createdAt: filters.sortOrder ?? "desc" }]
              : [
                  { currentAcademicYear: filters.sortOrder ?? "desc" },
                  { rollNumber: "asc" },
                ],
      skip,
      take: filters.pageSize,
    }),
    prisma.student.count({ where }),
  ]);

  return {
    students,
    pagination: {
      page: filters.page,
      pageSize: filters.pageSize,
      totalCount,
      totalPages: totalCount === 0 ? 0 : Math.ceil(totalCount / filters.pageSize),
    },
  };
}

/**
 * Returns only the institutions, departments, divisions, and academic years
 * inside the authenticated manager's authorised scope for filter/form selects.
 */
export async function getStudentScopeOptions(auth: AuthenticatedAcadlyUser) {
  const prisma = getPrismaClient();

  const managedInstIds = auth.isPlatformAdmin
    ? undefined
    : getManagedInstitutionIds(auth);

  if (
    !auth.isPlatformAdmin &&
    (!managedInstIds || managedInstIds.length === 0)
  ) {
    return {
      institutions: [],
      departments: [],
      divisions: [],
      academicYears: [],
    };
  }

  const divisionScopeClauses: Prisma.DivisionWhereInput[] = [];
  if (!auth.isPlatformAdmin) {
    for (const membership of auth.institutionRoles) {
      if (membership.role === "SUPER_ADMIN") {
        divisionScopeClauses.push({ institutionId: membership.institutionId });
      } else if (membership.role === "MANAGER") {
        const manager = auth.managerProfiles.find(
          (m) => m.institutionId === membership.institutionId
        );
        if (!manager) continue;
        for (const scope of manager.scopes) {
          if (scope.scopeType === "INSTITUTION") {
            divisionScopeClauses.push({
              institutionId: membership.institutionId,
            });
          } else if (scope.scopeType === "DEPARTMENT" && scope.departmentId) {
            divisionScopeClauses.push({
              institutionId: membership.institutionId,
              departmentId: scope.departmentId,
            });
          } else if (scope.scopeType === "DIVISION" && scope.divisionId) {
            divisionScopeClauses.push({
              institutionId: membership.institutionId,
              id: scope.divisionId,
            });
          }
        }
      }
    }

    if (divisionScopeClauses.length === 0) {
      return {
        institutions: [],
        departments: [],
        divisions: [],
        academicYears: [],
      };
    }
  }

  const [institutions, divisions] = await Promise.all([
    prisma.institution.findMany({
      where: {
        status: "ACTIVE",
        ...(managedInstIds ? { id: { in: managedInstIds } } : {}),
      },
      select: { id: true, code: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.division.findMany({
      where: {
        isActive: true,
        ...(divisionScopeClauses.length > 0
          ? { OR: divisionScopeClauses }
          : {}),
      },
      select: {
        id: true,
        institutionId: true,
        departmentId: true,
        name: true,
        academicYear: true,
        department: {
          select: { id: true, code: true, name: true, institutionId: true },
        },
      },
      orderBy: [{ academicYear: "desc" }, { name: "asc" }],
    }),
  ]);

  const deptMap = new Map<
    string,
    { id: string; institutionId: string; code: string; name: string }
  >();
  const yearSet = new Set<string>();

  for (const div of divisions) {
    deptMap.set(div.department.id, {
      id: div.department.id,
      institutionId: div.department.institutionId,
      code: div.department.code,
      name: div.department.name,
    });
    yearSet.add(div.academicYear);
  }

  return {
    institutions,
    departments: Array.from(deptMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
    divisions: divisions.map((d) => ({
      id: d.id,
      institutionId: d.institutionId,
      departmentId: d.departmentId,
      name: d.name,
      academicYear: d.academicYear,
    })),
    academicYears: Array.from(yearSet).sort().reverse(),
  };
}

/**
 * Updates permitted academic fields on a student record strictly inside the
 * manager's authorised scope. Never alters email, authProviderId, or roles.
 */
export async function updateStudentRecord(
  auth: AuthenticatedAcadlyUser,
  studentId: string,
  input: UpdateStudentInput
) {
  const prisma = getPrismaClient();

  const existing = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      userId: true,
      institutionId: true,
      departmentId: true,
      divisionId: true,
      rollNumber: true,
      enrollmentNumber: true,
      currentAcademicYear: true,
      status: true,
      user: { select: { id: true, accountStatus: true, authProviderId: true } },
    },
  });

  if (!existing) {
    throw new StudentServiceError("NOT_FOUND", "Student record not found.", 404);
  }

  if (
    !canManageDivision(
      auth,
      existing.institutionId,
      existing.departmentId,
      existing.divisionId
    )
  ) {
    throw new StudentServiceError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to modify this student record.",
      403
    );
  }

  const targetDeptId = input.departmentId ?? existing.departmentId;
  const targetDivId = input.divisionId ?? existing.divisionId;
  const targetAcademicYear =
    input.academicYear ?? existing.currentAcademicYear ?? "";
  const targetRoll = input.rollNumber ?? existing.rollNumber;

  if (
    targetDeptId !== existing.departmentId ||
    targetDivId !== existing.divisionId ||
    (input.academicYear && input.academicYear !== existing.currentAcademicYear)
  ) {
    const targetDivision = await prisma.division.findFirst({
      where: {
        id: targetDivId,
        institutionId: existing.institutionId,
        departmentId: targetDeptId,
        isActive: true,
      },
      select: { id: true, name: true, academicYear: true },
    });

    if (!targetDivision) {
      throw new StudentServiceError(
        "INVALID_DIVISION",
        "Target division was not found, is inactive, or does not belong to the selected department and institution.",
        400
      );
    }

    if (
      targetAcademicYear &&
      targetDivision.academicYear !== targetAcademicYear
    ) {
      throw new StudentServiceError(
        "ACADEMIC_YEAR_MISMATCH",
        `Division "${targetDivision.name}" belongs to academic year "${targetDivision.academicYear}", not "${targetAcademicYear}".`,
        400
      );
    }

    if (
      !canManageDivision(
        auth,
        existing.institutionId,
        targetDeptId,
        targetDivId
      )
    ) {
      throw new StudentServiceError(
        "FORBIDDEN_SCOPE",
        "You are not authorised to move students into the target department or division.",
        403
      );
    }
  }

  if (targetDivId !== existing.divisionId || targetRoll !== existing.rollNumber) {
    const dupRoll = await prisma.student.findUnique({
      where: {
        divisionId_rollNumber: {
          divisionId: targetDivId,
          rollNumber: targetRoll,
        },
      },
      select: { id: true },
    });

    if (dupRoll && dupRoll.id !== existing.id) {
      throw new StudentServiceError(
        "DUPLICATE_ROLL_NUMBER",
        `Roll number "${targetRoll}" is already assigned in the target division.`,
        409
      );
    }
  }

  if (
    input.enrollmentNumber !== undefined &&
    input.enrollmentNumber !== null &&
    input.enrollmentNumber !== existing.enrollmentNumber
  ) {
    const dupEnroll = await prisma.student.findFirst({
      where: {
        institutionId: existing.institutionId,
        enrollmentNumber: input.enrollmentNumber,
      },
      select: { id: true },
    });

    if (dupEnroll && dupEnroll.id !== existing.id) {
      throw new StudentServiceError(
        "DUPLICATE_ENROLLMENT_NUMBER",
        `Enrollment number "${input.enrollmentNumber}" is already registered in this institution.`,
        409
      );
    }
  }

  try {
    return await prisma.$transaction(async (tx) => {
      if (input.fullName !== undefined || input.status !== undefined) {
        const userUpdate: Prisma.UserUpdateInput = {};
        if (input.fullName !== undefined) {
          userUpdate.fullName = input.fullName;
        }
        if (input.status === "INACTIVE" || input.status === "SUSPENDED") {
          userUpdate.accountStatus =
            input.status === "SUSPENDED" ? "SUSPENDED" : "DEACTIVATED";
        } else if (
          input.status === "ACTIVE" ||
          input.status === "PENDING"
        ) {
          userUpdate.accountStatus = existing.user.authProviderId
            ? "ACTIVE"
            : "PENDING";
        }
        await tx.user.update({
          where: { id: existing.userId },
          data: userUpdate,
        });
      }

      if (input.status !== undefined) {
        const roleStatus =
          input.status === "INACTIVE" || input.status === "SUSPENDED"
            ? "REVOKED"
            : "ACTIVE";
        await tx.userInstitutionRole.updateMany({
          where: {
            userId: existing.userId,
            institutionId: existing.institutionId,
            role: "STUDENT",
          },
          data: { status: roleStatus },
        });
      }

      const updated = await tx.student.update({
        where: { id: existing.id },
        data: {
          ...(input.rollNumber !== undefined
            ? { rollNumber: input.rollNumber }
            : {}),
          ...(input.departmentId !== undefined
            ? { departmentId: targetDeptId }
            : {}),
          ...(input.divisionId !== undefined
            ? { divisionId: targetDivId }
            : {}),
          ...(input.academicYear !== undefined
            ? { currentAcademicYear: input.academicYear }
            : {}),
          ...(input.enrollmentNumber !== undefined
            ? { enrollmentNumber: input.enrollmentNumber }
            : {}),
          ...(input.admissionYear !== undefined
            ? { admissionYear: input.admissionYear }
            : {}),
          ...(input.status !== undefined
            ? {
                status: input.status,
                deactivatedAt:
                  input.status === "INACTIVE" || input.status === "SUSPENDED"
                    ? new Date()
                    : null,
              }
            : {}),
        },
        select: {
          id: true,
          userId: true,
          rollNumber: true,
          enrollmentNumber: true,
          admissionYear: true,
          currentAcademicYear: true,
          status: true,
          enrolledAt: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              avatarUrl: true,
              accountStatus: true,
            },
          },
          institution: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true } },
          division: { select: { id: true, name: true, academicYear: true } },
        },
      });

      await tx.activityLog.create({
        data: {
          institutionId: existing.institutionId,
          actorUserId: auth.userId,
          action: "UPDATE",
          entityType: "STUDENT",
          entityId: existing.id,
          summary: `Updated student record ${updated.rollNumber}.`,
          metadata: {
            updatedFields: Object.keys(input),
          },
        },
      });

      return updated;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new StudentServiceError(
        "DUPLICATE_REGISTRATION",
        "A student with the same roll number or enrollment number already exists.",
        409
      );
    }
    throw error;
  }
}

/**
 * Returns a single student record with safe academic profile fields.
 * Callers MUST enforce `assertCanAccessStudentRecord` before returning data.
 */
export async function getStudentProfileById(studentId: string) {
  const prisma = getPrismaClient();
  return prisma.student.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      userId: true,
      rollNumber: true,
      enrollmentNumber: true,
      admissionYear: true,
      currentAcademicYear: true,
      status: true,
      enrolledAt: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          avatarUrl: true,
          accountStatus: true,
        },
      },
      institution: {
        select: { id: true, code: true, name: true },
      },
      department: {
        select: { id: true, code: true, name: true },
      },
      division: {
        select: { id: true, name: true, academicYear: true },
      },
    },
  });
}
