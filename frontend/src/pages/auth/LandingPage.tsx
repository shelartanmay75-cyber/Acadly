import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { BrandMark } from "../../components/common/BrandMark";
import { ThemeToggle } from "../../components/common/ThemeToggle";
import { useAuth } from "../../context/AuthContext";

/**
 * Minimal public landing route confirming public routes remain accessible
 * without authentication.
 */
export function LandingPage() {
  const { status } = useAuth();

  return (
    <div className="acadly-backdrop flex min-h-screen flex-col px-6 py-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <BrandMark />
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link
            to={status === "authenticated" ? "/app" : "/login"}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium transition-colors"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
            }}
          >
            {status === "authenticated" ? "Open App" : "Sign in"}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center text-center animate-fade-up">
        <span
          className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium tracking-wide"
          style={{
            backgroundColor: "var(--cerulean-soft)",
            borderColor: "var(--cerulean-glow)",
            color: "var(--cerulean)",
          }}
        >
          Your College. In Sync.
        </span>

        <h1
          className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl"
          style={{ color: "var(--text-primary)" }}
        >
          Centralised academic coordination.
        </h1>

        <p
          className="mt-4 max-w-md text-sm leading-relaxed sm:text-base"
          style={{ color: "var(--text-secondary)" }}
        >
          Assignments, schedules, resources, and announcements kept in one
          synchronised platform for authorised students and academic managers.
        </p>

        <div className="mt-8">
          <Link
            to={status === "authenticated" ? "/app" : "/login"}
            className="inline-flex h-11 items-center gap-2 rounded-xl px-6 text-sm font-medium text-white shadow-lg transition-transform duration-150 active:scale-[0.98]"
            style={{
              backgroundColor: "var(--cerulean)",
              boxShadow: "0 10px 28px -10px var(--cerulean-glow)",
            }}
          >
            {status === "authenticated"
              ? "Continue to Acadly"
              : "Sign in with Google"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>
    </div>
  );
}
