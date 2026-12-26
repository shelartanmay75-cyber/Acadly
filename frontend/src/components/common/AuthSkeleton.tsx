import { BrandMark } from "./BrandMark";

/**
 * Minimal skeleton handoff displayed while the Supabase session is being
 * restored or verified against the backend, preventing layout jumps and
 * premature redirects.
 */
export function AuthSkeleton({ label = "Restoring session" }: { label?: string }) {
  return (
    <div
      className="acadly-backdrop flex min-h-screen flex-col items-center justify-center px-6"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <BrandMark />
          <div className="skeleton-shimmer h-8 w-[54px] rounded-full" />
        </div>

        <div className="acadly-surface rounded-2xl p-8 shadow-2xl shadow-black/20">
          <div className="space-y-3">
            <div className="skeleton-shimmer h-5 w-36 rounded-md" />
            <div className="skeleton-shimmer h-3.5 w-64 max-w-full rounded-md" />
          </div>

          <div className="mt-8 space-y-3">
            <div className="skeleton-shimmer h-11 w-full rounded-xl" />
            <div className="skeleton-shimmer h-3 w-48 mx-auto rounded-md" />
          </div>
        </div>

        <p
          className="text-center text-xs tracking-wide"
          style={{ color: "var(--text-muted)" }}
        >
          {label}…
        </p>
      </div>
    </div>
  );
}
