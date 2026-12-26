import { useEffect } from "react";
import { AlertCircle, Loader2, ShieldCheck, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { BrandMark } from "../../components/common/BrandMark";
import { ThemeToggle } from "../../components/common/ThemeToggle";
import { useAuth } from "../../context/AuthContext";
import { getSafeRedirectPath } from "../../routes/PublicOnlyRoute";

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

const POST_LOGIN_REDIRECT_KEY = "acadly-post-login-redirect";

export function LoginPage() {
  const { error, isBusy, loginWithGoogle, clearError } = useAuth();
  const location = useLocation();

  useEffect(() => {
    const target = getSafeRedirectPath(location.state, "");
    if (target) {
      try {
        window.sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, target);
      } catch {
        // Ignore storage restrictions.
      }
    }
  }, [location.state]);

  const handleGoogleSignIn = () => {
    const callbackUrl = `${window.location.origin}/auth/callback`;
    void loginWithGoogle(callbackUrl);
  };

  return (
    <div className="acadly-backdrop flex min-h-screen flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-md space-y-6 animate-fade-up">
        <div className="flex items-center justify-between">
          <Link to="/" className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--cerulean)] rounded-lg">
            <BrandMark />
          </Link>
          <ThemeToggle />
        </div>

        <div className="acadly-surface relative overflow-hidden rounded-2xl p-8 shadow-2xl shadow-black/25">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{
              background:
                "linear-gradient(90deg, transparent, var(--cerulean), var(--rose), transparent)",
            }}
          />

          <div className="space-y-2">
            <h1
              className="text-2xl font-semibold tracking-tight"
              style={{ color: "var(--text-primary)" }}
            >
              Sign in to Acadly
            </h1>
            <p
              className="text-sm leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              Use your authorised institutional Google account to continue.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-3 rounded-xl border p-3.5 text-sm"
              style={{
                backgroundColor: "var(--rose-soft)",
                borderColor: "var(--rose-border)",
                color: "var(--text-primary)",
              }}
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: "var(--rose)" }}
              />
              <p className="flex-1 text-xs leading-relaxed sm:text-sm">
                {error.message}
              </p>
              <button
                type="button"
                onClick={clearError}
                aria-label="Dismiss error"
                className="cursor-pointer rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="mt-7 space-y-4">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isBusy}
              className="flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl px-4 text-sm font-medium transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-65 active:scale-[0.99]"
              style={{
                backgroundColor: "var(--btn-google-bg)",
                color: "var(--btn-google-fg)",
              }}
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Redirecting to Google…
                </>
              ) : (
                <>
                  <GoogleIcon />
                  Continue with Google
                </>
              )}
            </button>

            <div
              className="flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs leading-relaxed"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border)",
                color: "var(--text-muted)",
              }}
            >
              <ShieldCheck
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--cerulean)" }}
              />
              <span>
                Google verifies your identity. Access and permissions are
                verified strictly by Acadly&apos;s backend.
              </span>
            </div>
          </div>
        </div>

        <p
          className="text-center text-xs tracking-wide"
          style={{ color: "var(--text-muted)" }}
        >
          Your College. In Sync.
        </p>
      </div>
    </div>
  );
}

export { POST_LOGIN_REDIRECT_KEY };
