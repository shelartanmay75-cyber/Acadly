import type {
  AccountStatus,
  AuthProvider,
  ManagerScopeType,
  UserRole,
} from "@prisma/client";

export type AuthErrorCode =
  | "MISSING_TOKEN"
  | "INVALID_TOKEN"
  | "SESSION_EXPIRED"
  | "EMAIL_UNVERIFIED"
  | "UNREGISTERED_ACCOUNT"
  | "ACCOUNT_INACTIVE"
  | "ACCOUNT_LINK_CONFLICT"
  | "AUTH_PROVIDER_ERROR"
  | "AUTH_CONFIG_ERROR";

export interface VerifiedAuthIdentity {
  supabaseUserId: string;
  email: string;
  emailVerified: boolean;
  fullName: string | null;
  avatarUrl: string | null;
  provider: AuthProvider;
}

export interface InstitutionRoleSummary {
  institutionId: string;
  role: UserRole;
}

export interface ManagerScopeSummary {
  scopeType: ManagerScopeType;
  departmentId: string | null;
  divisionId: string | null;
}

export interface ManagerProfileSummary {
  managerId: string;
  institutionId: string;
  scopes: ManagerScopeSummary[];
}

export interface StudentProfileSummary {
  studentId: string;
  institutionId: string;
  departmentId: string;
  divisionId: string;
}

export interface AuthenticatedAcadlyUser {
  userId: string;
  authProviderId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  accountStatus: AccountStatus;
  /** Server-resolved platform admin flag. Never accepted from client input. */
  isPlatformAdmin: boolean;
  /** Server-resolved active institution-specific role assignments. */
  institutionRoles: InstitutionRoleSummary[];
  /** Active manager profiles and their authorised scopes. */
  managerProfiles: ManagerProfileSummary[];
  /** Active/pending student profiles associated with this account. */
  studentProfiles: StudentProfileSummary[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedAcadlyUser;
    }
  }
}
