import type { Prisma, ResourceType, ResourceVisibility } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import { getSupabaseStorageClient } from "../config/supabase";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import {
  buildResourceStoragePath,
  FileValidationError,
  validateAcademicAttachmentFile,
} from "../utils/fileValidation.util";
import {
  RESOURCE_TYPE_OPTIONS,
  RESOURCE_VISIBILITY_OPTIONS,
  type CreateResourceInput,
  type UpdateResourceInput,
} from "../validators/resource.validator";
import { AuthorizationError } from "./authorization.service";
import {
  canManageDepartment,
  canManageDivision,
  canManageInstitution,
  hasAnyManagerAuthority,
} from "./managerScope.service";

const SIGNED_URL_TTL_SECONDS = 300;
const DEFAULT_PAGE_SIZE = 15;
const MAX_PAGE_SIZE = 50;

export class ResourceServiceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = "ResourceServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

interface RawResourceRow {
  id: string;
  institutionId: string;
  subjectId: string;
  uploadedByManagerId: string;
  title: string;
  description: string | null;
  resourceType: ResourceType;
  storageBucket: string | null;
  storagePath: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: bigint | null;
  visibility: ResourceVisibility;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  subject: {
    id: string;
    code: string;
    name: string;
    departmentId: string;
    department: { id: string; code: string; name: string };
  };
  uploadedByManager: {
    id: string;
    user: { id: string; fullName: string };
  };
  divisions: {
    divisionId: string;
    division: { id: string; name: string; departmentId: string; academicYear: string };
  }[];
  _count: {
    assignmentAttachments: number;
  };
}

const RESOURCE_SELECT = {
  id: true,
  institutionId: true,
  subjectId: true,
  uploadedByManagerId: true,
  title: true,
  description: true,
  resourceType: true,
  storageBucket: true,
  storagePath: true,
  fileName: true,
  mimeType: true,
  fileSizeBytes: true,
  visibility: true,
  isArchived: true,
  createdAt: true,
  updatedAt: true,
  subject: {
    select: {
      id: true,
      code: true,
      name: true,
      departmentId: true,
      department: { select: { id: true, code: true, name: true } },
    },
  },
  uploadedByManager: {
    select: {
      id: true,
      user: { select: { id: true, fullName: true } },
    },
  },
  divisions: {
    select: {
      divisionId: true,
      division: {
        select: { id: true, name: true, departmentId: true, academicYear: true },
      },
    },
  },
  _count: {
    select: { assignmentAttachments: true },
  },
} as const;

function serializeResource(row: RawResourceRow) {
  return {
    id: row.id,
    subjectId: row.subjectId,
    title: row.title,
    description: row.description,
    resourceType: row.resourceType,
    visibility: row.visibility,
    fileName: row.fileName,
    mimeType: row.mimeType,
    fileSizeBytes: row.fileSizeBytes !== null ? Number(row.fileSizeBytes) : 0,
    hasFile: Boolean(row.storageBucket && row.storagePath),
    subject: row.subject,
    divisions: row.divisions.map((d) => d.division),
    uploadedBy: row.uploadedByManager.user.fullName,
    uploadedByManagerId: row.uploadedByManagerId,
    attachmentUsageCount: row._count.assignmentAttachments,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function getStorageOrThrow() {
  try {
    return getSupabaseStorageClient();
  } catch (error) {
    throw new ResourceServiceError(
      "STORAGE_CONFIG_ERROR",
      error instanceof Error
        ? error.message
        : "Supabase Storage is not configured.",
      500
    );
  }
}

function assertManagerCanAccessResource(
  auth: AuthenticatedAcadlyUser,
  row: {
    institutionId: string;
    visibility: ResourceVisibility;
    uploadedByManagerId: string;
    subject: { departmentId: string };
    divisions: { division: { id: string; departmentId: string } }[];
  }
): void {
  if (auth.isPlatformAdmin) return;

  if (row.visibility === "INSTITUTION") {
    if (!canManageInstitution(auth, row.institutionId)) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "Institution-level access is required to manage this resource.",
        403
      );
    }
    return;
  }

  if (row.visibility === "DEPARTMENT") {
    if (!canManageDepartment(auth, row.institutionId, row.subject.departmentId)) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "Department-level access is required to manage this resource.",
        403
      );
    }
    return;
  }

  if (row.visibility === "PRIVATE") {
    const isUploader = auth.managerProfiles.some(
      (m) =>
        m.institutionId === row.institutionId &&
        m.managerId === row.uploadedByManagerId
    );
    if (
      !isUploader &&
      !canManageDepartment(auth, row.institutionId, row.subject.departmentId)
    ) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "You are not authorised to access this private resource.",
        403
      );
    }
    return;
  }

  // DIVISION visibility
  if (row.divisions.length === 0) {
    if (!canManageDepartment(auth, row.institutionId, row.subject.departmentId)) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "You are not authorised to access this resource.",
        403
      );
    }
    return;
  }

  const allAllowed = row.divisions.every((d) =>
    canManageDivision(
      auth,
      row.institutionId,
      d.division.departmentId,
      d.division.id
    )
  );
  if (!allAllowed) {
    throw new AuthorizationError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to manage resources targeting divisions outside your scope.",
      403
    );
  }
}

export async function getResourceOptions(auth: AuthenticatedAcadlyUser) {
  const prisma = getPrismaClient();
  const divClauses: Prisma.DivisionWhereInput[] = [];

  if (!auth.isPlatformAdmin) {
    for (const m of auth.institutionRoles) {
      if (m.role === "SUPER_ADMIN") {
        divClauses.push({ institutionId: m.institutionId });
        continue;
      }
      if (m.role !== "MANAGER") continue;
      const profile = auth.managerProfiles.find(
        (p) => p.institutionId === m.institutionId
      );
      if (!profile) continue;
      for (const s of profile.scopes) {
        if (s.scopeType === "INSTITUTION") {
          divClauses.push({ institutionId: m.institutionId });
        } else if (s.scopeType === "DEPARTMENT" && s.departmentId) {
          divClauses.push({
            institutionId: m.institutionId,
            departmentId: s.departmentId,
          });
        } else if (s.scopeType === "DIVISION" && s.divisionId) {
          divClauses.push({ institutionId: m.institutionId, id: s.divisionId });
        }
      }
    }

    if (divClauses.length === 0) {
      return {
        divisions: [],
        subjects: [],
        resourceTypes: RESOURCE_TYPE_OPTIONS,
        visibilities: RESOURCE_VISIBILITY_OPTIONS,
      };
    }
  }

  const divisions = await prisma.division.findMany({
    where: {
      isActive: true,
      ...(divClauses.length > 0 ? { OR: divClauses } : {}),
    },
    select: {
      id: true,
      institutionId: true,
      departmentId: true,
      name: true,
      academicYear: true,
      department: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ academicYear: "desc" }, { name: "asc" }],
  });

  if (divisions.length === 0) {
    return {
      divisions: [],
      subjects: [],
      resourceTypes: RESOURCE_TYPE_OPTIONS,
      visibilities: RESOURCE_VISIBILITY_OPTIONS,
    };
  }

  const instIds = Array.from(new Set(divisions.map((d) => d.institutionId)));
  const deptIds = Array.from(new Set(divisions.map((d) => d.departmentId)));

  const subjects = await prisma.subject.findMany({
    where: {
      isActive: true,
      institutionId: { in: instIds },
      departmentId: { in: deptIds },
    },
    select: {
      id: true,
      institutionId: true,
      departmentId: true,
      code: true,
      name: true,
      academicYear: true,
    },
    orderBy: [{ academicYear: "desc" }, { code: "asc" }],
  });

  return {
    divisions,
    subjects,
    resourceTypes: RESOURCE_TYPE_OPTIONS,
    visibilities: RESOURCE_VISIBILITY_OPTIONS,
  };
}

function buildManagerResourceScopeWhere(
  auth: AuthenticatedAcadlyUser
): Prisma.ResourceWhereInput | null {
  if (auth.isPlatformAdmin) return {};

  const clauses: Prisma.ResourceWhereInput[] = [];
  for (const m of auth.institutionRoles) {
    if (m.role === "SUPER_ADMIN") {
      clauses.push({ institutionId: m.institutionId });
      continue;
    }
    if (m.role !== "MANAGER") continue;
    const profile = auth.managerProfiles.find(
      (p) => p.institutionId === m.institutionId
    );
    if (!profile) continue;

    for (const s of profile.scopes) {
      if (s.scopeType === "INSTITUTION") {
        clauses.push({ institutionId: m.institutionId });
      } else if (s.scopeType === "DEPARTMENT" && s.departmentId) {
        clauses.push({
          institutionId: m.institutionId,
          subject: { departmentId: s.departmentId },
        });
      } else if (s.scopeType === "DIVISION" && s.divisionId) {
        clauses.push({
          institutionId: m.institutionId,
          visibility: "DIVISION",
          divisions: { some: { divisionId: s.divisionId } },
        });
      }
    }
  }

  if (clauses.length === 0) return null;
  return { OR: clauses };
}

export async function listResources(
  auth: AuthenticatedAcadlyUser,
  filters: {
    subjectId?: string;
    divisionId?: string;
    resourceType?: ResourceType;
    visibility?: ResourceVisibility;
    search?: string;
    sortBy?: "createdAt" | "title";
    sortOrder?: "asc" | "desc";
    page?: number;
    pageSize?: number;
  }
) {
  const isManager = hasAnyManagerAuthority(auth);
  if (!isManager) {
    throw new AuthorizationError(
      "FORBIDDEN_ROLE",
      "Only authorised Managers may access the resource library.",
      403
    );
  }

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, filters.pageSize ?? DEFAULT_PAGE_SIZE)
  );

  const scopeWhere = buildManagerResourceScopeWhere(auth);
  if (scopeWhere === null) {
    return {
      resources: [],
      pagination: { page, pageSize, total: 0, totalPages: 0 },
    };
  }

  const andClauses: Prisma.ResourceWhereInput[] = [
    { isArchived: false },
    scopeWhere,
  ];

  if (filters.subjectId) {
    andClauses.push({ subjectId: filters.subjectId });
  }
  if (filters.resourceType) {
    andClauses.push({ resourceType: filters.resourceType });
  }
  if (filters.visibility) {
    andClauses.push({ visibility: filters.visibility });
  }
  if (filters.divisionId) {
    andClauses.push({
      divisions: { some: { divisionId: filters.divisionId } },
    });
  }
  if (filters.search) {
    andClauses.push({
      OR: [
        { title: { contains: filters.search, mode: "insensitive" } },
        { fileName: { contains: filters.search, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.ResourceWhereInput = { AND: andClauses };
  const prisma = getPrismaClient();

  const orderBy: Prisma.ResourceOrderByWithRelationInput[] =
    filters.sortBy === "title"
      ? [{ title: filters.sortOrder ?? "asc" }, { createdAt: "desc" }]
      : [{ createdAt: filters.sortOrder ?? "desc" }];

  const [total, rows] = await Promise.all([
    prisma.resource.count({ where }),
    prisma.resource.findMany({
      where,
      select: RESOURCE_SELECT,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    resources: (rows as unknown as RawResourceRow[]).map(serializeResource),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    },
  };
}

export async function getResourceById(
  auth: AuthenticatedAcadlyUser,
  resourceId: string
) {
  if (!hasAnyManagerAuthority(auth)) {
    throw new AuthorizationError(
      "FORBIDDEN_ROLE",
      "Only authorised Managers may access resource details.",
      403
    );
  }

  const prisma = getPrismaClient();
  const row = (await prisma.resource.findUnique({
    where: { id: resourceId },
    select: RESOURCE_SELECT,
  })) as unknown as RawResourceRow | null;

  if (!row || row.isArchived) {
    throw new ResourceServiceError("NOT_FOUND", "Resource not found.", 404);
  }

  assertManagerCanAccessResource(auth, row);
  return serializeResource(row);
}

async function resolveAndValidateTargetScope(params: {
  auth: AuthenticatedAcadlyUser;
  subjectId: string;
  visibility: ResourceVisibility;
  divisionIds: string[];
}) {
  const prisma = getPrismaClient();
  const subject = await prisma.subject.findFirst({
    where: { id: params.subjectId, isActive: true },
    select: { id: true, institutionId: true, departmentId: true, code: true },
  });

  if (!subject) {
    throw new ResourceServiceError(
      "INVALID_SUBJECT",
      "Subject not found or inactive.",
      400
    );
  }

  if (params.visibility === "INSTITUTION") {
    if (!canManageInstitution(params.auth, subject.institutionId)) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "Institution-level authority is required for institution-wide resources.",
        403
      );
    }
    return { subject, validDivisions: [] as { id: string; departmentId: string }[] };
  }

  if (params.visibility === "DEPARTMENT" || params.visibility === "PRIVATE") {
    if (
      !canManageDepartment(
        params.auth,
        subject.institutionId,
        subject.departmentId
      )
    ) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "Department-level authority is required for this resource visibility.",
        403
      );
    }
    return { subject, validDivisions: [] as { id: string; departmentId: string }[] };
  }

  // DIVISION visibility
  if (params.divisionIds.length === 0) {
    throw new ResourceServiceError(
      "DIVISION_REQUIRED",
      "Select at least one target division.",
      400
    );
  }

  const divisions = await prisma.division.findMany({
    where: {
      id: { in: params.divisionIds },
      isActive: true,
    },
    select: { id: true, institutionId: true, departmentId: true },
  });

  if (divisions.length !== params.divisionIds.length) {
    throw new ResourceServiceError(
      "INVALID_DIVISION",
      "One or more selected divisions were not found or are inactive.",
      400
    );
  }

  for (const div of divisions) {
    if (
      div.institutionId !== subject.institutionId ||
      div.departmentId !== subject.departmentId
    ) {
      throw new ResourceServiceError(
        "SCOPE_MISMATCH",
        "Target divisions must belong to the same department and institution as the subject.",
        400
      );
    }
    if (
      !canManageDivision(
        params.auth,
        div.institutionId,
        div.departmentId,
        div.id
      )
    ) {
      throw new AuthorizationError(
        "FORBIDDEN_SCOPE",
        "You are not authorised to publish resources to one or more selected divisions.",
        403
      );
    }
  }

  return { subject, validDivisions: divisions };
}

export async function createResource(
  auth: AuthenticatedAcadlyUser,
  input: CreateResourceInput,
  file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  }
) {
  const { subject, validDivisions } = await resolveAndValidateTargetScope({
    auth,
    subjectId: input.subjectId,
    visibility: input.visibility,
    divisionIds: input.divisionIds,
  });

  const managerProfile = auth.managerProfiles.find(
    (m) => m.institutionId === subject.institutionId
  );
  if (!managerProfile) {
    throw new ResourceServiceError(
      "MANAGER_PROFILE_REQUIRED",
      "An active Manager profile in this institution is required to upload resources.",
      403
    );
  }

  const storage = getStorageOrThrow();
  const validated = validateAcademicAttachmentFile(
    file,
    storage.maxAttachmentBytes
  );
  const storagePath = buildResourceStoragePath(
    subject.institutionId,
    subject.id,
    validated.extension
  );

  const uploadRes = await storage.client.storage
    .from(storage.bucket)
    .upload(storagePath, file.buffer, {
      contentType: validated.mimeType,
      upsert: false,
      cacheControl: "3600",
    });

  if (uploadRes.error) {
    throw new ResourceServiceError(
      "STORAGE_UPLOAD_FAILED",
      "Failed to upload resource file to storage. Please try again.",
      502
    );
  }

  const prisma = getPrismaClient();

  try {
    const created = (await prisma.$transaction(async (tx) => {
      const resource = await tx.resource.create({
        data: {
          institutionId: subject.institutionId,
          subjectId: subject.id,
          uploadedByManagerId: managerProfile.managerId,
          title: input.title,
          description: input.description ?? null,
          resourceType: input.resourceType ?? validated.resourceType,
          storageBucket: storage.bucket,
          storagePath,
          fileName: validated.sanitizedFileName,
          mimeType: validated.mimeType,
          fileSizeBytes: BigInt(validated.sizeBytes),
          visibility: input.visibility,
          ...(validDivisions.length > 0
            ? {
                divisions: {
                  create: validDivisions.map((div) => ({
                    institutionId: subject.institutionId,
                    divisionId: div.id,
                  })),
                },
              }
            : {}),
        },
        select: RESOURCE_SELECT,
      });

      await tx.activityLog.create({
        data: {
          institutionId: subject.institutionId,
          actorUserId: auth.userId,
          action: "CREATE",
          entityType: "RESOURCE",
          entityId: resource.id,
          summary: `Uploaded resource "${input.title}" (${validated.sanitizedFileName}) for ${subject.code}.`,
          metadata: {
            subjectId: subject.id,
            visibility: input.visibility,
            mimeType: validated.mimeType,
            sizeBytes: validated.sizeBytes,
          },
        },
      });

      return resource;
    })) as unknown as RawResourceRow;

    return serializeResource(created);
  } catch (error) {
    await storage.client.storage
      .from(storage.bucket)
      .remove([storagePath])
      .catch(() => undefined);
    throw error;
  }
}

export async function updateResourceMetadata(
  auth: AuthenticatedAcadlyUser,
  resourceId: string,
  input: UpdateResourceInput
) {
  const prisma = getPrismaClient();
  const existing = (await prisma.resource.findUnique({
    where: { id: resourceId },
    select: RESOURCE_SELECT,
  })) as unknown as RawResourceRow | null;

  if (!existing || existing.isArchived) {
    throw new ResourceServiceError("NOT_FOUND", "Resource not found.", 404);
  }

  assertManagerCanAccessResource(auth, existing);

  const nextSubjectId = input.subjectId ?? existing.subjectId;
  const nextVisibility = input.visibility ?? existing.visibility;
  const nextDivisionIds =
    input.divisionIds !== undefined
      ? input.divisionIds
      : existing.divisions.map((d) => d.divisionId);

  const { subject, validDivisions } = await resolveAndValidateTargetScope({
    auth,
    subjectId: nextSubjectId,
    visibility: nextVisibility,
    divisionIds: nextDivisionIds,
  });

  const shouldSyncDivisions =
    input.visibility !== undefined || input.divisionIds !== undefined;

  const updated = (await prisma.$transaction(async (tx) => {
    if (shouldSyncDivisions) {
      await tx.resourceDivision.deleteMany({
        where: { resourceId: existing.id },
      });
      if (nextVisibility === "DIVISION" && validDivisions.length > 0) {
        await tx.resourceDivision.createMany({
          data: validDivisions.map((div) => ({
            institutionId: subject.institutionId,
            resourceId: existing.id,
            divisionId: div.id,
          })),
        });
      }
    }

    const row = await tx.resource.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.subjectId !== undefined ? { subjectId: subject.id } : {}),
        ...(input.resourceType !== undefined
          ? { resourceType: input.resourceType }
          : {}),
        ...(input.visibility !== undefined
          ? { visibility: nextVisibility }
          : {}),
      },
      select: RESOURCE_SELECT,
    });

    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "UPDATE",
        entityType: "RESOURCE",
        entityId: existing.id,
        summary: `Updated metadata for resource "${row.title}".`,
      },
    });

    return row;
  })) as unknown as RawResourceRow;

  return serializeResource(updated);
}

export async function replaceResourceFile(
  auth: AuthenticatedAcadlyUser,
  resourceId: string,
  file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  }
) {
  const prisma = getPrismaClient();
  const existing = (await prisma.resource.findUnique({
    where: { id: resourceId },
    select: RESOURCE_SELECT,
  })) as unknown as RawResourceRow | null;

  if (!existing || existing.isArchived) {
    throw new ResourceServiceError("NOT_FOUND", "Resource not found.", 404);
  }

  assertManagerCanAccessResource(auth, existing);

  const storage = getStorageOrThrow();
  const validated = validateAcademicAttachmentFile(
    file,
    storage.maxAttachmentBytes
  );
  const newPath = buildResourceStoragePath(
    existing.institutionId,
    existing.subjectId,
    validated.extension
  );

  const uploadRes = await storage.client.storage
    .from(storage.bucket)
    .upload(newPath, file.buffer, {
      contentType: validated.mimeType,
      upsert: false,
      cacheControl: "3600",
    });

  if (uploadRes.error) {
    throw new ResourceServiceError(
      "STORAGE_UPLOAD_FAILED",
      "Failed to upload replacement file. Existing file was preserved.",
      502
    );
  }

  const oldBucket = existing.storageBucket;
  const oldPath = existing.storagePath;

  let updated: RawResourceRow;
  try {
    updated = (await prisma.$transaction(async (tx) => {
      const row = await tx.resource.update({
        where: { id: existing.id },
        data: {
          storageBucket: storage.bucket,
          storagePath: newPath,
          fileName: validated.sanitizedFileName,
          mimeType: validated.mimeType,
          fileSizeBytes: BigInt(validated.sizeBytes),
          resourceType: validated.resourceType,
        },
        select: RESOURCE_SELECT,
      });

      await tx.activityLog.create({
        data: {
          institutionId: existing.institutionId,
          actorUserId: auth.userId,
          action: "UPDATE",
          entityType: "RESOURCE",
          entityId: existing.id,
          summary: `Replaced file for resource "${existing.title}" with "${validated.sanitizedFileName}".`,
        },
      });

      return row;
    })) as unknown as RawResourceRow;
  } catch (error) {
    // Roll back newly uploaded object so we do not leak storage files.
    await storage.client.storage
      .from(storage.bucket)
      .remove([newPath])
      .catch(() => undefined);
    throw error;
  }

  // Clean up previous object only after DB commit succeeds.
  if (oldBucket && oldPath && oldPath !== newPath) {
    await storage.client.storage
      .from(oldBucket)
      .remove([oldPath])
      .catch(() => undefined);
  }

  return serializeResource(updated);
}

export async function getResourceDownloadUrl(
  auth: AuthenticatedAcadlyUser,
  resourceId: string
) {
  if (!hasAnyManagerAuthority(auth)) {
    throw new AuthorizationError(
      "FORBIDDEN_ROLE",
      "Only authorised Managers may download resources from the library.",
      403
    );
  }

  const prisma = getPrismaClient();
  const row = (await prisma.resource.findUnique({
    where: { id: resourceId },
    select: RESOURCE_SELECT,
  })) as unknown as RawResourceRow | null;

  if (!row || row.isArchived) {
    throw new ResourceServiceError("NOT_FOUND", "Resource not found.", 404);
  }

  assertManagerCanAccessResource(auth, row);

  if (!row.storageBucket || !row.storagePath) {
    throw new ResourceServiceError(
      "FILE_NOT_AVAILABLE",
      "This resource does not have an attached storage file.",
      404
    );
  }

  const storage = getStorageOrThrow();
  const signed = await storage.client.storage
    .from(row.storageBucket)
    .createSignedUrl(row.storagePath, SIGNED_URL_TTL_SECONDS, {
      download: row.fileName ?? row.title,
    });

  if (signed.error || !signed.data?.signedUrl) {
    throw new ResourceServiceError(
      "SIGNED_URL_FAILED",
      "Unable to generate a secure download link for this resource.",
      502
    );
  }

  return {
    url: signed.data.signedUrl,
    fileName: row.fileName ?? row.title,
    mimeType: row.mimeType ?? "application/octet-stream",
    expiresInSeconds: SIGNED_URL_TTL_SECONDS,
  };
}

export async function deleteResource(
  auth: AuthenticatedAcadlyUser,
  resourceId: string
) {
  const prisma = getPrismaClient();
  const existing = (await prisma.resource.findUnique({
    where: { id: resourceId },
    select: RESOURCE_SELECT,
  })) as unknown as RawResourceRow | null;

  if (!existing) {
    throw new ResourceServiceError("NOT_FOUND", "Resource not found.", 404);
  }

  assertManagerCanAccessResource(auth, existing);

  if (existing._count.assignmentAttachments > 0) {
    throw new ResourceServiceError(
      "RESOURCE_IN_USE",
      "This resource is linked to one or more assignments. Remove it from those assignments before deleting.",
      409
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.resourceDivision.deleteMany({
      where: { resourceId: existing.id },
    });
    await tx.resource.delete({ where: { id: existing.id } });
    await tx.activityLog.create({
      data: {
        institutionId: existing.institutionId,
        actorUserId: auth.userId,
        action: "DELETE",
        entityType: "RESOURCE",
        entityId: existing.id,
        summary: `Deleted resource "${existing.title}" (${existing.fileName ?? "file"}).`,
      },
    });
  });

  let storageCleaned = true;
  if (existing.storageBucket && existing.storagePath) {
    try {
      const storage = getSupabaseStorageClient();
      const rm = await storage.client.storage
        .from(existing.storageBucket)
        .remove([existing.storagePath]);
      if (rm.error) {
        storageCleaned = false;
      }
    } catch {
      storageCleaned = false;
    }
  }

  return { deleted: true, storageCleaned };
}

export { FileValidationError };
