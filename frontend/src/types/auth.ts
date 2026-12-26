import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";

export type AuthFailureCode =
  | "AUTH_CONFIG_ERROR"
  | "OAUTH_FAILED"
  | "OAUTH_CANCELLED"
  | "SESSION_EXPIRED"
  | "INVALID_SESSION"
  | "SIGN_OUT_FAILED";

export interface AuthFailure {
  code: AuthFailureCode;
  message: string;
}

export interface AuthActionResult<T = void> {
  data: T | null;
  error: AuthFailure | null;
}

export interface AuthSessionSnapshot {
  session: Session | null;
  user: User | null;
  isExpired: boolean;
}

export interface AuthCallbackResult {
  session: Session | null;
  user: User | null;
  error: AuthFailure | null;
}

export type AuthStateListener = (
  event: AuthChangeEvent,
  session: Session | null
) => void;
