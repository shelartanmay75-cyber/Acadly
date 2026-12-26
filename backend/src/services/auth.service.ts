import type { AuthProvider } from "@prisma/client";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { getPrismaClient } from "../config/prisma";
import { getSupabaseAuthClient } from "../config/supabase";
import type {
  AuthenticatedAcadlyUser,
  AuthErrorCode,
  VerifiedAuthIdentity,
} from "../types/auth.types";

/**
 * Typed authentication error carrying a safe client-facing message and HTTP status.
 * Never includes access tokens, keys, or database credentials.
 */
export class AuthError extends Error {
  public readonly code: AuthErrorCode;
  public readonly statusCode: number;

  constructor(code: AuthErrorCode, message: string, statusCode: number) {
    super(message);
    this.name = "AuthError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function resolveAuthProvider(supabaseUser: SupabaseUser): AuthProvider {
  const provider = (supabaseUser.app_metadata?.provider ?? "").toLowerCase();
  if (provider === "google") {
    return "GOOGLE";
  }
  if (provider === "email") {
    return "EMAIL";
  }
  return "OTHER";
}

function extractVerifiedIdentity(
  supabaseUser: SupabaseUser
): VerifiedAuthIdentity {
  if (!supabaseUser.id || !supabaseUser.email) {
    throw new AuthError(
      "INVALID_TOKEN",
      "Authenticated token is missing required user identity claims.",
      401
    );
  }

  // Rely strictly on Supabase Auth's server-managed verification timestamps.
  // Never trust user-editable `user_metadata.email_verified`.
  const emailVerified =
    Boolean(supabaseUser.email_confirmed_at) ||
    Boolean(supabaseUser.confirmed_at);

  const fullNameRaw =
    typeof supabaseUser.user_metadata?.full_name === "string"
      ? supabaseUser.user_metadata.full_name
      : typeof supabaseUser.user_metadata?.name === "string"
        ? supabaseUser.user_metadata.name
        : null;

  const avatarUrlRaw =
    typeof supabaseUser.user_metadata?.avatar_url === "string"
      ? supabaseUser.user_metadata.avatar_url
      : typeof supabaseUser.user_metadata?.picture === "string"
        ? supabaseUser.user_metadata.picture
        : null;

  return {
    supabaseUserId: supabaseUser.id,
    email: normalizeEmail(supabaseUser.email),
    emailVerified,
    fullName: fullNameRaw?.trim() || null,
    avatarUrl: avatarUrlRaw?.trim() || null,
    provider: resolveAuthProvider(supabaseUser),
  };
}

/**
 * Extracts a Bearer token from an Authorization header.
 */
export function extractBearerToken(
  authorizationHeader: string | undefined
): string {
  if (!authorizationHeader) {
    throw new AuthError(
      "MISSING_TOKEN",
      "Authentication required. Provide a Bearer access token.",
      401
    );
  }

  const parts = authorizationHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer" || !parts[1]) {
    throw new AuthError(
      "INVALID_TOKEN",
      "Invalid Authorization header format. Expected: Bearer <access_token>.",
      401
    );
  }

  return parts[1];
}

/**
 * Verifies a Supabase-issued access token directly with Supabase Auth
 * (`auth.getUser`) so signature, expiration, and session revocation are enforced
 * without maintaining a parallel JWT system in Acadly.
 */
export async function verifySupabaseAccessToken(
  accessToken: string
): Promise<VerifiedAuthIdentity> {
  if (!accessToken || !accessToken.trim()) {
    throw new AuthError(
      "MISSING_TOKEN",
      "Authentication token is missing.",
      401
    );
  }

  let supabase;
  try {
    supabase = getSupabaseAuthClient();
  } catch (error) {
    throw new AuthError(
      "AUTH_CONFIG_ERROR",
      error instanceof Error
        ? error.message
        : "Authentication provider is not configured.",
      500
    );
  }

  let data: { user: SupabaseUser | null };
  let error: { message?: string; status?: number; code?: string } | null;

  try {
    const response = await supabase.auth.getUser(accessToken);
    data = response.data;
    error = response.error;
  } catch {
    throw new AuthError(
      "AUTH_PROVIDER_ERROR",
      "Unable to verify authentication session with Supabase Auth.",
      503
    );
  }

  if (error || !data.user) {
    const message = (error?.message ?? "").toLowerCase();
    const code = (error?.code ?? "").toLowerCase();

    if (
      message.includes("expired") ||
      code === "session_expired" ||
      code === "bad_jwt"
    ) {
      throw new AuthError(
        "SESSION_EXPIRED",
        "Authentication session has expired or is no longer valid. Please sign in again.",
        401
      );
    }

    if (error?.status && error.status >= 500) {
      throw new AuthError(
        "AUTH_PROVIDER_ERROR",
        "Authentication service is temporarily unavailable.",
        503
      );
    }

    throw new AuthError(
      "INVALID_TOKEN",
      "Invalid authentication token. Please sign in again.",
      401
    );
  }

  return extractVerifiedIdentity(data.user);
}

const acadlyUserInclude = {
  memberships: {
    where: { status: "ACTIVE" as const },
    select: {
      institutionId: true,
      role: true,
    },
  },
  managerProfiles: {
    where: { status: "ACTIVE" as const },
    select: {
      id: true,
      institutionId: true,
      scopes: {
        select: {
          scopeType: true,
          departmentId: true,
          divisionId: true,
        },
      },
    },
  },
  studentProfiles: {
    where: { status: { in: ["ACTIVE" as const, "PENDING" as const] } },
    select: {
      id: true,
      institutionId: true,
      departmentId: true,
      divisionId: true,
    },
  },
};

function hasAuthorisedAcadlyProfile(user: {
  isPlatformAdmin: boolean;
  memberships: Array<{ institutionId: string; role: string }>;
  managerProfiles: Array<{ institutionId: string }>;
  studentProfiles: Array<{ institutionId: string }>;
}): boolean {
  if (user.isPlatformAdmin) {
    return true;
  }

  const hasSuperAdminRole = user.memberships.some(
    (m) => m.role === "SUPER_ADMIN"
  );
  if (hasSuperAdminRole) {
    return true;
  }

  const hasAuthorisedManager = user.managerProfiles.some((profile) =>
    user.memberships.some(
      (m) => m.institutionId === profile.institutionId && m.role === "MANAGER"
    )
  );
  if (hasAuthorisedManager) {
    return true;
  }

  const hasApprovedStudent = user.studentProfiles.some((profile) =>
    user.memberships.some(
      (m) => m.institutionId === profile.institutionId && m.role === "STUDENT"
    )
  );
  return hasApprovedStudent;
}

/**
 * Maps a verified Supabase Auth identity to an existing Acadly `User` record.
 *
 * Security invariants:
 * - Google authentication proves identity only; it NEVER creates new users
 *   with privileges and NEVER assigns/elevates roles.
 * - Pre-registered records (where `authProviderId` is null) must hold an
 *   approved registration (Student `PENDING`/`ACTIVE`, active Manager, or
 *   Super Admin) and are linked atomically by verified email on first sign-in.
 * - Rejects conflicting `authProviderId` bindings and prevents race conditions
 *   so one user can never claim another student's registration.
 */
export async function resolveAcadlyUser(
  identity: VerifiedAuthIdentity
): Promise<AuthenticatedAcadlyUser> {
  const prisma = getPrismaClient();

  let user = await prisma.user.findUnique({
    where: { authProviderId: identity.supabaseUserId },
    include: acadlyUserInclude,
  });

  if (!user) {
    if (!identity.emailVerified) {
      throw new AuthError(
        "EMAIL_UNVERIFIED",
        "Your email address must be verified before linking an Acadly account.",
        403
      );
    }

    const existingByEmail = await prisma.user.findUnique({
      where: { email: identity.email },
      include: acadlyUserInclude,
    });

    if (!existingByEmail) {
      throw new AuthError(
        "UNREGISTERED_ACCOUNT",
        "No authorised Acadly registration is found for this email address.",
        403
      );
    }

    if (
      existingByEmail.authProviderId &&
      existingByEmail.authProviderId !== identity.supabaseUserId
    ) {
      throw new AuthError(
        "ACCOUNT_LINK_CONFLICT",
        "This Acadly account is already linked to a different authentication identity.",
        403
      );
    }

    if (
      existingByEmail.accountStatus === "SUSPENDED" ||
      existingByEmail.accountStatus === "DEACTIVATED"
    ) {
      throw new AuthError(
        "ACCOUNT_INACTIVE",
        "Your Acadly account is currently inactive. Contact your academic manager.",
        403
      );
    }

    if (!hasAuthorisedAcadlyProfile(existingByEmail)) {
      throw new AuthError(
        "UNREGISTERED_ACCOUNT",
        "No approved student or manager registration is active for this email address.",
        403
      );
    }

    const now = new Date();
    const linkedUser = await prisma.$transaction(async (tx) => {
      // Atomic conditional claim prevents two concurrent sign-ins from racing
      // to link the same pre-registered account.
      const claim = await tx.user.updateMany({
        where: {
          id: existingByEmail.id,
          authProviderId: null,
        },
        data: {
          authProviderId: identity.supabaseUserId,
          authProvider: identity.provider,
          avatarUrl: existingByEmail.avatarUrl ?? identity.avatarUrl,
          accountStatus:
            existingByEmail.accountStatus === "PENDING"
              ? "ACTIVE"
              : existingByEmail.accountStatus,
          lastLoginAt: now,
        },
      });

      if (claim.count !== 1) {
        throw new AuthError(
          "ACCOUNT_LINK_CONFLICT",
          "This Acadly registration has already been claimed by another sign-in.",
          403
        );
      }

      // Activate pre-registered student records linked to this verified account.
      await tx.student.updateMany({
        where: {
          userId: existingByEmail.id,
          status: "PENDING",
        },
        data: {
          status: "ACTIVE",
          enrolledAt: now,
        },
      });

      return tx.user.findUniqueOrThrow({
        where: { id: existingByEmail.id },
        include: acadlyUserInclude,
      });
    });

    user = linkedUser;
  } else {
    if (
      user.accountStatus === "SUSPENDED" ||
      user.accountStatus === "DEACTIVATED"
    ) {
      throw new AuthError(
        "ACCOUNT_INACTIVE",
        "Your Acadly account is currently inactive. Contact your academic manager.",
        403
      );
    }

    if (!hasAuthorisedAcadlyProfile(user)) {
      throw new AuthError(
        "UNREGISTERED_ACCOUNT",
        "No approved student or manager registration is active for this account.",
        403
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
  }

  return {
    userId: user.id,
    authProviderId: identity.supabaseUserId,
    email: user.email,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    accountStatus: user.accountStatus,
    isPlatformAdmin: user.isPlatformAdmin,
    institutionRoles: user.memberships.map((m) => ({
      institutionId: m.institutionId,
      role: m.role,
    })),
    managerProfiles: user.managerProfiles.map((m) => ({
      managerId: m.id,
      institutionId: m.institutionId,
      scopes: m.scopes.map((s) => ({
        scopeType: s.scopeType,
        departmentId: s.departmentId,
        divisionId: s.divisionId,
      })),
    })),
    studentProfiles: user.studentProfiles.map((s) => ({
      studentId: s.id,
      institutionId: s.institutionId,
      departmentId: s.departmentId,
      divisionId: s.divisionId,
    })),
  };
}
