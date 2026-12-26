import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import {
  getCurrentSession,
  handleOAuthCallback,
  onAuthStateChange,
  signInWithGoogle,
  signOut,
} from "../services/auth.service";
import {
  fetchAuthenticatedUser,
  type BackendUserProfile,
} from "../services/api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthUIError {
  code: string;
  message: string;
}

interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  supabaseUser: User | null;
  user: BackendUserProfile | null;
  error: AuthUIError | null;
  isBusy: boolean;
  loginWithGoogle: (redirectTo?: string) => Promise<void>;
  logout: () => Promise<void>;
  completeOAuthCallback: () => Promise<{ ok: boolean; error: AuthUIError | null }>;
  refreshSession: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<Session | null>(null);
  const [supabaseUser, setSupabaseUser] = useState<User | null>(null);
  const [user, setUser] = useState<BackendUserProfile | null>(null);
  const [error, setError] = useState<AuthUIError | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const verificationIdRef = useRef(0);

  const resetToUnauthenticated = useCallback(
    async (nextError: AuthUIError | null, shouldSignOut: boolean) => {
      if (shouldSignOut) {
        await signOut().catch(() => undefined);
      }
      setSession(null);
      setSupabaseUser(null);
      setUser(null);
      setError(nextError);
      setStatus("unauthenticated");
    },
    []
  );

  const verifyWithBackend = useCallback(
    async (activeSession: Session): Promise<{ ok: boolean; error: AuthUIError | null }> => {
      const verificationId = ++verificationIdRef.current;
      const result = await fetchAuthenticatedUser(activeSession.access_token);

      if (verificationId !== verificationIdRef.current) {
        return { ok: false, error: null };
      }

      if (result.error || !result.data) {
        const apiError = result.error ?? {
          code: "INVALID_RESPONSE",
          message: "Unable to verify session with Acadly.",
          status: 500,
        };

        const uiError: AuthUIError = {
          code: apiError.code,
          message: apiError.message,
        };

        // Expired/invalid tokens (401) or unauthorised accounts (403) must not
        // remain authenticated inside protected routes.
        if (apiError.status === 401 || apiError.status === 403) {
          await resetToUnauthenticated(uiError, true);
        } else {
          await resetToUnauthenticated(uiError, false);
        }

        return { ok: false, error: uiError };
      }

      setSession(activeSession);
      setSupabaseUser(activeSession.user);
      setUser(result.data);
      setError(null);
      setStatus("authenticated");
      return { ok: true, error: null };
    },
    [resetToUnauthenticated]
  );

  const restoreSession = useCallback(async () => {
    setStatus("loading");
    const result = await getCurrentSession();

    if (result.error) {
      await resetToUnauthenticated(
        { code: result.error.code, message: result.error.message },
        result.error.code === "SESSION_EXPIRED" ||
          result.error.code === "INVALID_SESSION"
      );
      return;
    }

    if (!result.data?.session) {
      await resetToUnauthenticated(null, false);
      return;
    }

    await verifyWithBackend(result.data.session);
  }, [resetToUnauthenticated, verifyWithBackend]);

  useEffect(() => {
    let active = true;

    // On the OAuth callback route, let AuthCallbackPage drive PKCE / error
    // handling so URL error parameters are never masked by restoreSession().
    if (window.location.pathname !== "/auth/callback") {
      void restoreSession();
    }

    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onAuthStateChange((event, nextSession) => {
        if (!active) {
          return;
        }

        if (event === "SIGNED_OUT" || !nextSession) {
          setSession(null);
          setSupabaseUser(null);
          setUser(null);
          setStatus("unauthenticated");
          return;
        }

        if (event === "TOKEN_REFRESHED") {
          setSession(nextSession);
          setSupabaseUser(nextSession.user);
          return;
        }

        if (event === "SIGNED_IN") {
          // On /auth/callback, AuthCallbackPage explicitly runs
          // completeOAuthCallback() -> verifyWithBackend(). Skipping here
          // avoids a duplicate verification race that could falsely bounce
          // a valid login back to /login.
          if (window.location.pathname === "/auth/callback") {
            return;
          }
          void verifyWithBackend(nextSession);
        }
      });
    } catch {
      // Missing Supabase env vars are already surfaced by restoreSession().
    }

    return () => {
      active = false;
      verificationIdRef.current += 1;
      unsubscribe?.();
    };
  }, [restoreSession, verifyWithBackend]);

  const loginWithGoogle = useCallback(async (redirectTo?: string) => {
    setError(null);
    setIsBusy(true);
    try {
      const result = await signInWithGoogle(redirectTo);
      if (result.error) {
        setError({
          code: result.error.code,
          message: result.error.message,
        });
        setIsBusy(false);
      }
      // On success, Supabase redirects the browser to Google OAuth.
    } catch {
      setError({
        code: "OAUTH_FAILED",
        message: "Unable to start Google sign-in. Please try again.",
      });
      setIsBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsBusy(true);
    try {
      const result = await signOut();
      if (result.error) {
        setError({
          code: result.error.code,
          message: result.error.message,
        });
        return;
      }
      await resetToUnauthenticated(null, false);
    } finally {
      setIsBusy(false);
    }
  }, [resetToUnauthenticated]);

  const completeOAuthCallback = useCallback(async () => {
    setStatus("loading");
    const callbackResult = await handleOAuthCallback();

    if (callbackResult.error || !callbackResult.session) {
      const callbackError: AuthUIError = callbackResult.error ?? {
        code: "OAUTH_FAILED",
        message: "Google sign-in could not be completed.",
      };
      await resetToUnauthenticated(callbackError, false);
      return { ok: false, error: callbackError };
    }

    return verifyWithBackend(callbackResult.session);
  }, [resetToUnauthenticated, verifyWithBackend]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      supabaseUser,
      user,
      error,
      isBusy,
      loginWithGoogle,
      logout,
      completeOAuthCallback,
      refreshSession: restoreSession,
      clearError,
    }),
    [
      status,
      session,
      supabaseUser,
      user,
      error,
      isBusy,
      loginWithGoogle,
      logout,
      completeOAuthCallback,
      restoreSession,
      clearError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
}
