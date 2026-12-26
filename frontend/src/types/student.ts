export type StudentStatus =
  | "PENDING"
  | "ACTIVE"
  | "INACTIVE"
  | "GRADUATED"
  | "TRANSFERRED"
  | "SUSPENDED";

export interface StudentRecord {
  id: string;
  rollNumber: string;
  enrollmentNumber: string | null;
  admissionYear: number | null;
  currentAcademicYear: string | null;
  status: StudentStatus;
  enrolledAt: string | null;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl?: string | null;
    accountStatus: "PENDING" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
  };
  institution: {
    id: string;
    code: string;
    name: string;
  };
  department: {
    id: string;
    code: string;
    name: string;
  };
  division: {
    id: string;
    name: string;
    academicYear: string;
  };
}

export interface StudentPagination {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface StudentListResponse {
  students: StudentRecord[];
  pagination: StudentPagination;
}

export interface StudentScopeOptions {
  institutions: Array<{ id: string; code: string; name: string }>;
  departments: Array<{
    id: string;
    institutionId: string;
    code: string;
    name: string;
  }>;
  divisions: Array<{
    id: string;
    institutionId: string;
    departmentId: string;
    name: string;
    academicYear: string;
  }>;
  academicYears: string[];
}

export interface StudentListQuery {
  search?: string;
  departmentId?: string;
  divisionId?: string;
  academicYear?: string;
  status?: StudentStatus;
  sortBy?: "academicYear" | "fullName" | "rollNumber" | "createdAt";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface PreRegisterStudentPayload {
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

export interface UpdateStudentPayload {
  fullName?: string;
  rollNumber?: string;
  departmentId?: string;
  divisionId?: string;
  academicYear?: string;
  enrollmentNumber?: string | null;
  admissionYear?: number | null;
  status?: StudentStatus;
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
  imported: Array<{
    rowNumber?: number;
    studentId: string;
    fullName: string;
    email: string;
    rollNumber: string;
    departmentCode: string;
    divisionName: string;
    academicYear: string;
    status: StudentStatus;
  }>;
  rejected: RejectedStudentRow[];
}
