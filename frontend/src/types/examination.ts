export type ExaminationType =
  | "CA"
  | "UNIT_TEST"
  | "MIDTERM"
  | "PRACTICAL"
  | "VIVA"
  | "FINAL"
  | "SUPPLEMENTARY"
  | "OTHER";

export type ExaminationStatus = "UPCOMING" | "COMPLETED" | "CANCELLED";
export type ExaminationStatusFilter = ExaminationStatus | "ALL";

export interface ExaminationTypeOption {
  value: ExaminationType;
  label: string;
  shortLabel: string;
}

export interface ExaminationDivisionOption {
  id: string;
  institutionId: string;
  departmentId: string;
  name: string;
  academicYear: string;
  department: { id: string; code: string; name: string };
}

export interface ExaminationSubjectOption {
  id: string;
  institutionId: string;
  departmentId: string;
  code: string;
  name: string;
  academicYear: string;
}

export interface ExaminationOptions {
  divisions: ExaminationDivisionOption[];
  subjects: ExaminationSubjectOption[];
  examTypes: ExaminationTypeOption[];
}

export interface ExaminationItem {
  id: string;
  divisionId: string;
  subjectId: string;
  title: string;
  examType: ExaminationType;
  examTypeLabel: string;
  examDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string | null; // HH:MM
  venue: string | null;
  instructions: string | null;
  isArchived: boolean;
  status: ExaminationStatus;
  subject: { id: string; code: string; name: string };
  division: {
    id: string;
    name: string;
    departmentId: string;
    academicYear: string;
    department: { id: string; code: string; name: string };
  };
  createdAt: string;
  updatedAt: string;
}

export interface CreateExaminationPayload {
  title: string;
  examType: ExaminationType;
  divisionId: string;
  subjectId: string;
  examDate: string;
  startTime: string;
  endTime?: string;
  venue?: string;
  instructions?: string;
}

export interface UpdateExaminationPayload {
  title?: string;
  examType?: ExaminationType;
  subjectId?: string;
  examDate?: string;
  startTime?: string;
  endTime?: string | null;
  venue?: string | null;
  instructions?: string | null;
}
