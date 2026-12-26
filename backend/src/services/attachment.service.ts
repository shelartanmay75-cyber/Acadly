import { getPrismaClient } from "../config/prisma";
import { getSupabaseStorageClient } from "../config/supabase";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import {
  buildAssignmentStoragePath,
  FileValidationError,
  validateAcademicAttachmentFile,
} from "../utils/fileValidation.util";
import {
  assertCanManageAssignmentForDivisions,
  AuthorizationError,
} from "./authorization.service";
import { hasAnyManagerAuthority } from "./managerScope.service";

const SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

export class AttachmentServiceError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = "AttachmentServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

async function loadAssignmentForAccess(assignmentId: string) {
  const prisma = getPrismaClient();
  return prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      institutionId: true,
      subjectId: true,
      title: true,
      status: true,
      archivedAt: true,
      divisions: {
        select: {
          divisionId: true,
          division: {
            select: {
              id: true,
              institutionId: true,
              departmentId: true,
              name: true,
            },
          },
        },
      },
    },
  });
}

function assertReadAccessToAssignment(
  auth: AuthenticatedAcadlyUser,
  assignment: NonNullable<Awaited<ReturnType<typeof loadAssignmentForAccess>>>
): void {
  if (hasAnyManagerAuthority(auth)) {
    assertCanManageAssignmentForDivisions(
      auth,
      assignment.institutionId,
      assignment.divisions.map((d) => d.division)
    );
    return;
  }

  // Students can access attachments ONLY on published, unarchived assignments
  // targeted to their own division in the same institution.
  if (assignment.status !== "PUBLISHED" || assignment.archivedAt !== null) {
    throw new AuthorizationError(
      "FORBIDDEN",
      "Attachments for unpublished or archived assignments are not accessible.",
      403
    );
  }

  const targetDivIds = new Set(assignment.divisions.map((d) => d.divisionId));
  const isInTargetDivision = auth.studentProfiles.some(
    (sp) =>
      sp.institutionId === assignment.institutionId &&
      targetDivIds.has(sp.divisionId)
  );

  if (!isInTargetDivision) {
    throw new AuthorizationError(
      "FORBIDDEN_SCOPE",
      "You are not authorised to access attachments for this assignment.",
      403
    );
  }
}

function serializeAttachment(link: {
  id: string;
  createdAt: Date;
  resource: {
    id: string;
    title: string;
    fileName: string | null;
    mimeType: string | null;
    fileSizeBytes: bigint | null;
    resourceType: string;
    createdAt: Date;
    uploadedByManager: {
      user: { fullName: string };
    };
  };
}) {
  return {
    attachmentId: link.id,
    resourceId: link.resource.id,
    fileName: link.resource.fileName ?? link.resource.title,
    mimeType: link.resource.mimeType ?? "application/octet-stream",
    fileSizeBytes:
      link.resource.fileSizeBytes !== null
        ? Number(link.resource.fileSizeBytes)
        : 0,
    resourceType: link.resource.resourceType,
    uploadedBy: link.resource.uploadedByManager.user.fullName,
    uploadedAt: link.resource.createdAt.toISOString(),
  };
}

export async function listAssignmentAttachments(
  auth: AuthenticatedAcadlyUser,
  assignmentId: string
) {
  const assignment = await loadAssignmentForAccess(assignmentId);
  if (!assignment) {
    throw new AttachmentServiceError("NOT_FOUND", "Assignment not found.", 404);
  }

  assertReadAccessToAssignment(auth, assignment);

  const prisma = getPrismaClient();
  const links = await prisma.assignmentAttachment.findMany({
    where: {
      assignmentId: assignment.id,
      institutionId: assignment.institutionId,
      resource: { isArchived: false },
    },
    select: {
      id: true,
      createdAt: true,
      resource: {
        select: {
          id: true,
          title: true,
          fileName: true,
          mimeType: true,
          fileSizeBytes: true,
          resourceType: true,
          createdAt: true,
          uploadedByManager: {
            select: { user: { select: { fullName: true } } },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return links.map(serializeAttachment);
}

export async function uploadAssignmentAttachment(
  auth: AuthenticatedAcadlyUser,
  assignmentId: string,
  file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  }
) {
  const assignment = await loadAssignmentForAccess(assignmentId);
  if (!assignment) {
    throw new AttachmentServiceError("NOT_FOUND", "Assignment not found.", 404);
  }

  assertCanManageAssignmentForDivisions(
    auth,
    assignment.institutionId,
    assignment.divisions.map((d) => d.division)
  );

  if (assignment.status === "ARCHIVED") {
    throw new AttachmentServiceError(
      "ASSIGNMENT_ARCHIVED",
      "Cannot upload attachments to an archived assignment.",
      400
    );
  }

  const managerProfile = auth.managerProfiles.find(
    (m) => m.institutionId === assignment.institutionId
  );
  if (!managerProfile) {
    throw new AttachmentServiceError(
      "MANAGER_PROFILE_REQUIRED",
      "An active Manager profile in this institution is required to upload attachments.",
      403
    );
  }

  let storage;
  try {
    storage = getSupabaseStorageClient();
  } catch (error) {
    throw new AttachmentServiceError(
      "STORAGE_CONFIG_ERROR",
      error instanceof Error
        ? error.message
        : "Supabase Storage is not configured.",
      500
    );
  }

  const validated = validateAcademicAttachmentFile(
    file,
    storage.maxAttachmentBytes
  );
  const storagePath = buildAssignmentStoragePath(
    assignment.institutionId,
    assignment.id,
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
    throw new AttachmentServiceError(
      "STORAGE_UPLOAD_FAILED",
      "Failed to upload attachment to storage. Please try again.",
      502
    );
  }

  const prisma = getPrismaClient();

  try {
    const link = await prisma.$transaction(async (tx) => {
      const resource = await tx.resource.create({
        data: {
          institutionId: assignment.institutionId,
          subjectId: assignment.subjectId,
          uploadedByManagerId: managerProfile.managerId,
          title: validated.sanitizedFileName,
          resourceType: validated.resourceType,
          storageBucket: storage.bucket,
          storagePath,
          fileName: validated.sanitizedFileName,
          mimeType: validated.mimeType,
          fileSizeBytes: BigInt(validated.sizeBytes),
          visibility: "DIVISION",
        },
        select: { id: true },
      });

      const createdLink = await tx.assignmentAttachment.create({
        data: {
          institutionId: assignment.institutionId,
          assignmentId: assignment.id,
          resourceId: resource.id,
        },
        select: {
          id: true,
          createdAt: true,
          resource: {
            select: {
              id: true,
              title: true,
              fileName: true,
              mimeType: true,
              fileSizeBytes: true,
              resourceType: true,
              createdAt: true,
              uploadedByManager: {
                select: { user: { select: { fullName: true } } },
              },
            },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          institutionId: assignment.institutionId,
          actorUserId: auth.userId,
          action: "CREATE",
          entityType: "RESOURCE",
          entityId: resource.id,
          summary: `Uploaded attachment "${validated.sanitizedFileName}" for "${assignment.title}".`,
          metadata: {
            assignmentId: assignment.id,
            mimeType: validated.mimeType,
            sizeBytes: validated.sizeBytes,
          },
        },
      });

      return createdLink;
    });

    return serializeAttachment(link);
  } catch (error) {
    // Prevent orphaned objects if DB persistence fails.
    await storage.client.storage
      .from(storage.bucket)
      .remove([storagePath])
      .catch(() => undefined);
    throw error;
  }
}

export async function getAssignmentAttachmentSignedUrl(
  auth: AuthenticatedAcadlyUser,
  assignmentId: string,
  resourceId: string
) {
  const assignment = await loadAssignmentForAccess(assignmentId);
  if (!assignment) {
    throw new AttachmentServiceError("NOT_FOUND", "Assignment not found.", 404);
  }

  assertReadAccessToAssignment(auth, assignment);

  const prisma = getPrismaClient();
  const link = await prisma.assignmentAttachment.findFirst({
    where: {
      assignmentId: assignment.id,
      resourceId,
      institutionId: assignment.institutionId,
      resource: { isArchived: false },
    },
    select: {
      resource: {
        select: {
          id: true,
          storageBucket: true,
          storagePath: true,
          fileName: true,
          mimeType: true,
        },
      },
    },
  });

  if (!link || !link.resource.storagePath || !link.resource.storageBucket) {
    throw new AttachmentServiceError("NOT_FOUND", "Attachment not found.", 404);
  }

  let storage;
  try {
    storage = getSupabaseStorageClient();
  } catch (error) {
    throw new AttachmentServiceError(
      "STORAGE_CONFIG_ERROR",
      error instanceof Error
        ? error.message
        : "Supabase Storage is not configured.",
      500
    );
  }

  const signed = await storage.client.storage
    .from(link.resource.storageBucket)
    .createSignedUrl(link.resource.storagePath, SIGNED_URL_TTL_SECONDS, {
      download: link.resource.fileName ?? undefined,
    });

  if (signed.error || !signed.data?.signedUrl) {
    throw new AttachmentServiceError(
      "SIGNED_URL_FAILED",
      "Unable to generate a secure download link for this attachment.",
      502
    );
  }

  return {
    url: signed.data.signedUrl,
    fileName: link.resource.fileName ?? "attachment",
    mimeType: link.resource.mimeType ?? "application/octet-stream",
    expiresInSeconds: SIGNED_URL_TTL_SECONDS,
  };
}

export async function deleteAssignmentAttachment(
  auth: AuthenticatedAcadlyUser,
  assignmentId: string,
  resourceId: string
) {
  const assignment = await loadAssignmentForAccess(assignmentId);
  if (!assignment) {
    throw new AttachmentServiceError("NOT_FOUND", "Assignment not found.", 404);
  }

  assertCanManageAssignmentForDivisions(
    auth,
    assignment.institutionId,
    assignment.divisions.map((d) => d.division)
  );

  if (assignment.status === "ARCHIVED") {
    throw new AttachmentServiceError(
      "ASSIGNMENT_ARCHIVED",
      "Cannot remove attachments from an archived assignment.",
      400
    );
  }

  const prisma = getPrismaClient();
  const link = await prisma.assignmentAttachment.findFirst({
    where: {
      assignmentId: assignment.id,
      resourceId,
      institutionId: assignment.institutionId,
    },
    select: {
      id: true,
      resource: {
        select: {
          id: true,
          fileName: true,
          storageBucket: true,
          storagePath: true,
          _count: {
            select: {
              assignmentAttachments: true,
              divisions: true,
            },
          },
        },
      },
    },
  });

  if (!link) {
    throw new AttachmentServiceError("NOT_FOUND", "Attachment not found.", 404);
  }

  const shouldDeleteUnderlying =
    link.resource._count.assignmentAttachments <= 1 &&
    link.resource._count.divisions === 0;

  await prisma.$transaction(async (tx) => {
    await tx.assignmentAttachment.delete({ where: { id: link.id } });

    if (shouldDeleteUnderlying) {
      await tx.resource.delete({ where: { id: link.resource.id } });
    }

    await tx.activityLog.create({
      data: {
        institutionId: assignment.institutionId,
        actorUserId: auth.userId,
        action: "DELETE",
        entityType: "RESOURCE",
        entityId: link.resource.id,
        summary: `Removed attachment "${link.resource.fileName ?? link.resource.id}" from "${assignment.title}".`,
      },
    });
  });

  if (
    shouldDeleteUnderlying &&
    link.resource.storageBucket &&
    link.resource.storagePath
  ) {
    try {
      const storage = getSupabaseStorageClient();
      await storage.client.storage
        .from(link.resource.storageBucket)
        .remove([link.resource.storagePath]);
    } catch {
      // Storage cleanup best-effort after DB commit; avoid failing a completed unlink.
    }
  }
}

export { FileValidationError };
