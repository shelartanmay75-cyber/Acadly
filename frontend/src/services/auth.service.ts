import { getSupabaseClient } from "./supabase";
import type {
  AuthActionResult,
  AuthCallbackResult,
  AuthFailure,
  AuthSessionSnapshot,
  AuthStateListener,
} from "../types/auth";

const EXPIRY_BUFFER_SECONDS = 30;

function toConfigFailure(error: unknown): AuthFailure {
  return {
    code: "AUTH_CONFIG_ERROR",
    message:
      error instanceof Error
        ? error.message
        : "Supabase authentication client is not configured.",
  };
}

function getDefaultRedirectUrl(): string {
  const configured = import.meta.env.VITE_AUTH_REDIRECT_URL?.trim();
  if (configured) {
    return configured;
  }
  return `${window.location.origin}/auth/callback`;
}

function parseOAuthUrlError(): AuthFailure | null {
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(
    window.location.hash.replace(/^#/, "")
  );

  const errorParam = searchParams.get("error") ?? hashParams.get("error");
  if (!errorParam) {
    return null;
  }

  const description =
    searchParams.get("error_description") ??
    hashParams.get("error_description") ??
    "Google sign-in could not be completed.";

  const normalized = errorParam.toLowerCase();
  const isCancelled =
    normalized === "access_denied" ||
    description.toLowerCase().includes("cancel");

  return {
    code: isCancelled ? "OAUTH_CANCELLED" : "OAUTH_FAILED",
    message: description,
  };
}

function clearOAuthUrlParams(): void {
  const url = new URL(window.location.href);
  const paramsToRemove = [
    "code",
    "error",
    "error_code",
    "error_description",
  ];
  let changed = false;

  for (const param of paramsToRemove) {
    if (url.searchParams.has(param)) {
      url.searchParams.delete(param);
      changed = true;
    }
  }

  if (
    url.hash &&
    (url.hash.includes("access_token=") || url.hash.includes("error="))
  ) {
    url.hash = "";
    changed = true;
  }

  if (changed) {
    window.history.replaceState({}, document.title, url.toString());
  }
}

function isSessionExpired(expiresAt: number | undefined): boolean {
  if (!expiresAt) {
    return false;
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  return expiresAt - nowSeconds <= EXPIRY_BUFFER_SECONDS;
}

/**
 * Starts Google OAuth sign-in via Supabase Auth.
 * Google authentication proves identity only; Acadly roles are determined
 * exclusively by the backend.
 */
export async function signInWithGoogle(
  redirectTo?: string
): Promise<AuthActionResult<{ url: string }>> {
  let supabase;
  try {
    supabase = getSupabaseClient();
  } catch (error) {
    return { data: null, error: toConfigFailure(error) };
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: redirectTo ?? getDefaultRedirectUrl(),
      queryParams: {
        prompt: "select_account",
      },
    },
  });

  if (error || !data.url) {
    return {
      data: null,
      error: {
        code: "OAUTH_FAILED",
        message:
          error?.message ?? "Failed to initiate Google OAuth sign-in flow.",
      },
    };
  }

  return { data: { url: data.url }, error: null };
}

/**
 * Handles the OAuth callback URL, surfacing provider error/cancellation states,
 * resolving the Supabase PKCE session, and removing OAuth parameters from the URL.
 */
export async function handleOAuthCallback(): Promise<AuthCallbackResult> {
  const urlError = parseOAuthUrlError();
  if (urlError) {
    clearOAuthUrlParams();
    return { session: null, user: null, error: urlError };
  }

  let supabase;
  try {
    supabase = getSupabaseClient();
  } catch (error) {
    return { session: null, user: null, error: toConfigFailure(error) };
  }

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      return {
        session: null,
        user: null,
        error: {
          code: "INVALID_SESSION",
          message:
            error.message || "Unable to establish an authenticated session.",
        },
      };
    }

    if (!data.session) {
      const searchParams = new URLSearchParams(window.location.search);
      const code = searchParams.get("code");

      if (code) {
        const exchange = await supabase.auth.exchangeCodeForSession(code);
        if (exchange.error || !exchange.data.session) {
          return {
            session: null,
            user: null,
            error: {
              code: "OAUTH_FAILED",
              message:
                exchange.error?.message ??
                "Failed to complete Google sign-in session exchange.",
            },
          };
        }

        return {
          session: exchange.data.session,
          user: exchange.data.session.user,
          error: null,
        };
      }

      return {
        session: null,
        user: null,
        error: {
          code: "INVALID_SESSION",
          message: "No active authentication session was found.",
        },
      };
    }

    if (isSessionExpired(data.session.expires_at)) {
      const refreshed = await supabase.auth.refreshSession();
      if (refreshed.error || !refreshed.data.session) {
        return {
          session: null,
          user: null,
          error: {
            code: "SESSION_EXPIRED",
            message: "Your session has expired. Please sign in again.",
          },
        };
      }

      return {
        session: refreshed.data.session,
        user: refreshed.data.session.user,
        error: null,
      };
    }

    return {
      session: data.session,
      user: data.session.user,
      error: null,
    };
  } finally {
    clearOAuthUrlParams();
  }
}

/**
 * Returns the current Supabase session snapshot, attempting to refresh when
 * close to expiry.
 */
export async function getCurrentSession(): Promise<
  AuthActionResult<AuthSessionSnapshot>
> {
  let supabase;
  try {
    supabase = getSupabaseClient();
  } catch (error) {
    return { data: null, error: toConfigFailure(error) };
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    return {
      data: { session: null, user: null, isExpired: false },
      error: {
        code: "INVALID_SESSION",
        message: error.message || "Unable to read authentication session.",
      },
    };
  }

  if (!data.session) {
    return {
      data: { session: null, user: null, isExpired: false },
      error: null,
    };
  }

  if (isSessionExpired(data.session.expires_at)) {
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.error || !refreshed.data.session) {
      return {
        data: { session: null, user: null, isExpired: true },
        error: {
          code: "SESSION_EXPIRED",
          message: "Your session has expired. Please sign in again.",
        },
      };
    }

    return {
      data: {
        session: refreshed.data.session,
        user: refreshed.data.session.user,
        isExpired: false,
      },
      error: null,
    };
  }

  return {
    data: {
      session: data.session,
      user: data.session.user,
      isExpired: false,
    },
    error: null,
  };
}

/**
 * Returns a valid Supabase access token for `Authorization: Bearer <token>`
 * requests to the Acadly backend, or null if signed out / expired.
 */
export async function getAccessToken(): Promise<string | null> {
  const result = await getCurrentSession();
  if (result.error || !result.data?.session) {
    return null;
  }
  return result.data.session.access_token;
}

/**
 * Signs the user out of the current Supabase session.
 */
export async function signOut(): Promise<AuthActionResult> {
  let supabase;
  try {
    supabase = getSupabaseClient();
  } catch (error) {
    return { data: null, error: toConfigFailure(error) };
  }

  const { error } = await supabase.auth.signOut();
  if (error) {
    return {
      data: null,
      error: {
        code: "SIGN_OUT_FAILED",
        message: error.message || "Failed to sign out.",
      },
    };
  }

  return { data: null, error: null };
}

/**
 * Subscribes to Supabase auth state changes and returns an unsubscribe function.
 */
export function onAuthStateChange(listener: AuthStateListener): () => void {
  const supabase = getSupabaseClient();
  const { data } = supabase.auth.onAuthStateChange(listener);
  return () => data.subscription.unsubscribe();
}
