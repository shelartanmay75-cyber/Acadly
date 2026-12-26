export type DayOfWeek =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

export interface TimetableEntry {
  id: string;
  divisionId: string;
  subjectId: string;
  dayOfWeek: DayOfWeek;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  room: string | null;
  academicYear: string;
  isActive: boolean;
  subject: { id: string; code: string; name: string };
  division: { id: string; name: string; departmentId: string; academicYear: string };
}

export interface TimetableOptions {
  divisions: Array<{
    id: string;
    institutionId: string;
    departmentId: string;
    name: string;
    academicYear: string;
    department: { id: string; code: string; name: string };
  }>;
  subjects: Array<{
    id: string;
    institutionId: string;
    departmentId: string;
    code: string;
    name: string;
    academicYear: string;
  }>;
}
