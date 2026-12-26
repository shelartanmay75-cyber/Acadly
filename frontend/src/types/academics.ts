export interface InstitutionOption {
  id: string;
  code: string;
  name: string;
}

export interface AcademicsMeta {
  institutions: InstitutionOption[];
  capabilities: {
    canCreateDepartment: boolean;
    canCreateDivisionOrSubject: boolean;
  };
}

export interface DepartmentRecord {
  id: string;
  institutionId: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  institution: InstitutionOption;
  _count: {
    divisions: number;
    subjects: number;
    students: number;
  };
  canEdit: boolean;
  canDelete: boolean;
  canManageChildren: boolean;
}

export interface DepartmentDetail {
  id: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  institution: InstitutionOption;
  divisions: Array<{
    id: string;
    name: string;
    academicYear: string;
    isActive: boolean;
    _count: { students: number };
  }>;
  subjects: Array<{
    id: string;
    name: string;
    code: string;
    academicYear: string;
    isActive: boolean;
  }>;
}

export interface DivisionRecord {
  id: string;
  institutionId: string;
  departmentId: string;
  name: string;
  academicYear: string;
  yearOfStudy: number | null;
  semester: number | null;
  batchLabel: string | null;
  isActive: boolean;
  createdAt: string;
  department: { id: string; code: string; name: string };
  institution: InstitutionOption;
  _count: {
    students: number;
    timetables: number;
    examinations: number;
    assignmentDivisions: number;
  };
  canEdit: boolean;
  canDelete: boolean;
}

export interface DivisionDetail {
  id: string;
  name: string;
  academicYear: string;
  yearOfStudy: number | null;
  semester: number | null;
  batchLabel: string | null;
  isActive: boolean;
  department: { id: string; code: string; name: string };
  institution: InstitutionOption;
  students: Array<{
    id: string;
    rollNumber: string;
    status: string;
    user: { fullName: string; email: string };
  }>;
  linkedSubjects: Array<{ id: string; code: string; name: string }>;
}

export interface SubjectRecord {
  id: string;
  institutionId: string;
  departmentId: string;
  name: string;
  code: string;
  academicYear: string;
  yearOfStudy: number | null;
  semester: number | null;
  credits: number | null;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  department: { id: string; code: string; name: string };
  institution: InstitutionOption;
  linkedDivisions: Array<{ id: string; name: string }>;
  _count: {
    assignments: number;
    resources: number;
    timetables: number;
    examinations: number;
  };
  canEdit: boolean;
  canDelete: boolean;
}
