import type { UserRole } from "@prisma/client";
import { getPrismaClient } from "../config/prisma";
import type { AuthenticatedAcadlyUser } from "../types/auth.types";
import {
  AuthorizationError,
  assertRoleAssignmentAllowed,
} from "./authorization.service";

export interface AssignInstitutionRoleInput {
  targetUserId: string;
  institutionId: string;
  role: UserRole;
}

/**
 * Trusted server-side role assignment service.
 * Enforces self-promotion prohibition, role enum validation, and
 * institution/platform authority via `assertRoleAssignmentAllowed`.
 */
export async function assignInstitutionRole(
  actor: AuthenticatedAcadlyUser,
  input: AssignInstitutionRoleInput
) {
  assertRoleAssignmentAllowed(actor, {
    targetUserId: input.targetUserId,
    targetInstitutionId: input.institutionId,
    role: input.role,
  });

  const prisma = getPrismaClient();

  const [targetUser, institution] = await Promise.all([
    prisma.user.findUnique({
      where: { id: input.targetUserId },
      select: { id: true, accountStatus: true },
    }),
    prisma.institution.findUnique({
      where: { id: input.institutionId },
      select: { id: true, status: true },
    }),
  ]);

  if (!targetUser) {
    throw new AuthorizationError("NOT_FOUND", "Target user not found.", 404);
  }

  if (
    targetUser.accountStatus === "SUSPENDED" ||
    targetUser.accountStatus === "DEACTIVATED"
  ) {
    throw new AuthorizationError(
      "ACCOUNT_INACTIVE",
      "Cannot assign an active role to a suspended or deactivated user account.",
      400
    );
  }

  if (!institution || institution.status !== "ACTIVE") {
    throw new AuthorizationError(
      "INVALID_INSTITUTION",
      "Target institution was not found or is not active.",
      404
    );
  }

  return prisma.$transaction(async (tx) => {
    const membership = await tx.userInstitutionRole.upsert({
      where: {
        userId_institutionId_role: {
          userId: input.targetUserId,
          institutionId: input.institutionId,
          role: input.role,
        },
      },
      update: {
        status: "ACTIVE",
        assignedById: actor.userId,
        assignedAt: new Date(),
      },
      create: {
        userId: input.targetUserId,
        institutionId: input.institutionId,
        role: input.role,
        status: "ACTIVE",
        assignedById: actor.userId,
      },
      select: {
        id: true,
        userId: true,
        institutionId: true,
        role: true,
        status: true,
        assignedAt: true,
      },
    });

    await tx.activityLog.create({
      data: {
        institutionId: input.institutionId,
        actorUserId: actor.userId,
        action: "ASSIGN_ROLE",
        entityType: "ROLE_ASSIGNMENT",
        entityId: membership.id,
        summary: `Assigned role ${input.role} to user ${input.targetUserId}.`,
        metadata: {
          role: input.role,
          targetUserId: input.targetUserId,
        },
      },
    });

    return membership;
  });
}
