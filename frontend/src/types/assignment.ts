export type AssignmentStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";

export type AssignmentTaskType =
  | "ASSIGNMENT"
  | "LAB"
  | "HOMEWORK"
  | "PROJECT"
  | "QUIZ"
  | "CA_TASK"
  | "OTHER";

export interface AssignmentRecord {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  taskType: AssignmentTaskType;
  dueDate: string;
  status: AssignmentStatus;
  publishedAt: string | null;
  createdAt: string;
  subject: {
    id: string;
    code: string;
    name: string;
  };
  divisions: Array<{
    id: string;
    name: string;
  }>;
  attachmentCount: number;
  completionCount?: number;
}

export interface UpdateAssignmentPayload {
  title?: string;
  description?: string | null;
  instructions?: string | null;
  taskType?: AssignmentTaskType;
  subjectId?: string;
  divisionIds?: string[];
  dueDate?: string;
}

export interface DeadlineUpdateResult {
  previousDueDate: string;
  newDueDate: string;
  assignment: AssignmentRecord;
}

export interface AssignmentAttachmentItem {
  attachmentId: string;
  resourceId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  resourceType: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface SignedAttachmentDownload {
  url: string;
  fileName: string;
  mimeType: string;
  expiresInSeconds: number;
}

export interface AssignmentFormOptions {
  subjects: Array<{
    id: string;
    institutionId: string;
    departmentId: string;
    name: string;
    code: string;
    academicYear: string;
  }>;
  divisions: Array<{
    id: string;
    institutionId: string;
    departmentId: string;
    name: string;
    academicYear: string;
    department: { id: string; code: string; name: string };
  }>;
  resources: Array<{
    id: string;
    institutionId: string;
    subjectId: string;
    title: string;
    resourceType: string;
  }>;
}

export interface CreateAssignmentPayload {
  title: string;
  description?: string;
  instructions?: string;
  taskType: AssignmentTaskType;
  subjectId: string;
  divisionIds: string[];
  dueDate: string;
  status: "DRAFT" | "PUBLISHED";
  publishedAt?: string;
  resourceIds?: string[];
}
