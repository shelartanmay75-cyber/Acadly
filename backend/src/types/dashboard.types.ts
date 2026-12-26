import type { AnnouncementScope, AssignmentType } from "@prisma/client";

export type DeadlineUrgency = "Overdue" | "Due Soon" | "Scheduled";

export interface DashboardSummaryStats {
  totalStudents: number;
  activeAssignments: number;
  pendingCompletions: number;
  upcomingExaminations: number;
}

export interface DashboardDeadlineItem {
  id: string;
  title: string;
  taskType: AssignmentType;
  subject: {
    id: string;
    name: string;
    code: string;
  };
  divisions: Array<{
    id: string;
    name: string;
  }>;
  dueDate: string;
  pendingCompletions: number;
  status: DeadlineUrgency;
}

export interface DashboardAnnouncementItem {
  id: string;
  title: string;
  preview: string;
  publishedAt: string;
  scope: AnnouncementScope;
  targetLabel: string;
}

export interface DashboardOverviewMeta {
  scopeLabel: string;
  activeInstitutions: number;
  activeDivisions: number;
  lastUpdatedAt: string;
}

export interface ManagerDashboardResponse {
  stats: DashboardSummaryStats;
  deadlines: {
    upcoming: DashboardDeadlineItem[];
    overdue: DashboardDeadlineItem[];
  };
  announcements: DashboardAnnouncementItem[];
  overview: DashboardOverviewMeta;
}
