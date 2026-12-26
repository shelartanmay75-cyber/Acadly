export type ResourceType =
  | "PDF"
  | "DOCUMENT"
  | "SLIDES"
  | "SPREADSHEET"
  | "IMAGE"
  | "VIDEO"
  | "LINK"
  | "OTHER";

export type ResourceVisibility =
  | "DIVISION"
  | "DEPARTMENT"
  | "INSTITUTION"
  | "PRIVATE";

export interface ResourceTypeOption {
  value: ResourceType;
  label: string;
}

export interface ResourceVisibilityOption {
  value: ResourceVisibility;
  label: string;
}

export interface ResourceDivisionOption {
  id: string;
  institutionId: string;
  departmentId: string;
  name: string;
  academicYear: string;
  department: { id: string; code: string; name: string };
}

export interface ResourceSubjectOption {
  id: string;
  institutionId: string;
  departmentId: string;
  code: string;
  name: string;
  academicYear: string;
}

export interface ResourceOptions {
  divisions: ResourceDivisionOption[];
  subjects: ResourceSubjectOption[];
  resourceTypes: ResourceTypeOption[];
  visibilities: ResourceVisibilityOption[];
}

export interface ResourceItem {
  id: string;
  subjectId: string;
  title: string;
  description: string | null;
  resourceType: ResourceType;
  visibility: ResourceVisibility;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number;
  hasFile: boolean;
  subject: {
    id: string;
    code: string;
    name: string;
    departmentId: string;
    department: { id: string; code: string; name: string };
  };
  divisions: {
    id: string;
    name: string;
    departmentId: string;
    academicYear: string;
  }[];
  uploadedBy: string;
  uploadedByManagerId: string;
  attachmentUsageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ResourcePagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ResourceListResponse {
  resources: ResourceItem[];
  pagination: ResourcePagination;
}

export interface UpdateResourcePayload {
  title?: string;
  description?: string | null;
  subjectId?: string;
  resourceType?: ResourceType;
  visibility?: ResourceVisibility;
  divisionIds?: string[];
}
