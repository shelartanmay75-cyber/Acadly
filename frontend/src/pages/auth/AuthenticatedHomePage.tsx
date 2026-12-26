import { CheckCircle2, Loader2, LogOut } from "lucide-react";
import { BrandMark } from "../../components/common/BrandMark";
import { ThemeToggle } from "../../components/common/ThemeToggle";
import { useAuth } from "../../context/AuthContext";

/**
 * Minimal authenticated session verification screen (intentionally not a dashboard).
 * Confirms protected-route access, restored session identity, and logout.
 */
export function AuthenticatedHomePage() {
  const { user, logout, isBusy } = useAuth();

  return (
    <div className="acadly-backdrop flex min-h-screen flex-col px-6 py-6">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between">
        <BrandMark />
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => void logout()}
            disabled={isBusy}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
            }}
          >
            {isBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 items-center justify-center animate-fade-up">
        <div className="acadly-surface w-full rounded-2xl p-8 shadow-2xl shadow-black/20">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: "var(--cerulean-soft)",
                borderColor: "var(--cerulean-glow)",
                color: "var(--cerulean)",
              }}
            >
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h1
                className="text-lg font-semibold tracking-tight"
                style={{ color: "var(--text-primary)" }}
              >
                Session verified
              </h1>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Authenticated via Supabase Google OAuth
              </p>
            </div>
          </div>

          <dl
            className="mt-6 space-y-3 rounded-xl border p-4 text-sm"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border)",
            }}
          >
            <div className="flex items-center justify-between gap-4">
              <dt className="text-xs" style={{ color: "var(--text-muted)" }}>
                Name
              </dt>
              <dd
                className="truncate font-medium"
                style={{ color: "var(--text-primary)" }}
              >
                {user?.fullName ?? "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-xs" style={{ color: "var(--text-muted)" }}>
                Email
              </dt>
              <dd
                className="truncate font-medium"
                style={{ color: "var(--text-primary)" }}
              >
                {user?.email ?? "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-xs" style={{ color: "var(--text-muted)" }}>
                Status
              </dt>
              <dd
                className="rounded-full px-2.5 py-0.5 text-xs font-medium"
                style={{
                  backgroundColor: "var(--cerulean-soft)",
                  color: "var(--cerulean)",
                }}
              >
                {user?.accountStatus ?? "ACTIVE"}
              </dd>
            </div>
          </dl>
        </div>
      </main>
    </div>
  );
}
