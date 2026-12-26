import type { StudentStatus } from "@prisma/client";

export const REQUIRED_STUDENT_CSV_COLUMNS = [
  "full_name",
  "email",
  "roll_number",
  "department",
  "division",
  "academic_year",
] as const;

export const ALLOWED_REGISTRATION_STATUSES: ReadonlySet<StudentStatus> =
  new Set<StudentStatus>(["PENDING", "INACTIVE"]);

export interface PreRegisterStudentInput {
  fullName: string;
  email: string;
  rollNumber: string;
  institutionId: string;
  departmentId: string;
  divisionId: string;
  academicYear: string;
  enrollmentNumber?: string;
  admissionYear?: number;
  status?: "PENDING" | "INACTIVE";
}

export interface UpdateStudentInput {
  fullName?: string;
  rollNumber?: string;
  departmentId?: string;
  divisionId?: string;
  academicYear?: string;
  enrollmentNumber?: string | null;
  admissionYear?: number | null;
  status?: StudentStatus;
}

export type StudentSortBy =
  | "academicYear"
  | "fullName"
  | "rollNumber"
  | "createdAt";
export type SortOrder = "asc" | "desc";

export interface StudentListFilters {
  institutionId?: string;
  departmentId?: string;
  divisionId?: string;
  academicYear?: string;
  status?: StudentStatus;
  search?: string;
  sortBy?: StudentSortBy;
  sortOrder?: SortOrder;
  page: number;
  pageSize: number;
}

export interface ImportedStudentSummary {
  rowNumber?: number;
  studentId: string;
  userId: string;
  fullName: string;
  email: string;
  rollNumber: string;
  institutionCode: string;
  departmentCode: string;
  divisionName: string;
  academicYear: string;
  status: StudentStatus;
}

export interface RejectedStudentRow {
  rowNumber: number;
  email?: string;
  rollNumber?: string;
  errors: string[];
}

export interface StudentImportResult {
  summary: {
    totalRows: number;
    importedCount: number;
    rejectedCount: number;
    dryRun: boolean;
  };
  imported: ImportedStudentSummary[];
  rejected: RejectedStudentRow[];
}
