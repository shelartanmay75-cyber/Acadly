import { Loader2, LogOut } from "lucide-react";
import { BrandMark } from "../common/BrandMark";
import { ThemeToggle } from "../common/ThemeToggle";
import type { BackendUserProfile } from "../../services/api";

interface ManagerDashboardHeaderProps {
  user: BackendUserProfile | null;
  isBusy: boolean;
  onLogout: () => void;
  showTopBar?: boolean;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  if (parts.length === 0) {
    return "M";
  }
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
}

function getFirstName(fullName: string | undefined): string {
  if (!fullName) {
    return "Manager";
  }
  const first = fullName.trim().split(/\s+/)[0];
  return first || "Manager";
}

export function ManagerDashboardHeader({
  user,
  isBusy,
  onLogout,
  showTopBar = true,
}: ManagerDashboardHeaderProps) {
  const displayName = user?.fullName?.trim() || "Academic Manager";
  const firstName = getFirstName(user?.fullName);

  return (
    <>
      {showTopBar && (
        <div
          className="border-b"
          style={{
            borderColor: "var(--md-border)",
            backgroundColor: "var(--md-bg)",
          }}
        >
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <BrandMark />
              <span
                className="hidden h-4 w-px sm:inline-block"
                style={{ backgroundColor: "var(--md-border-hover)" }}
                aria-hidden="true"
              />
              <span
                className="hidden text-xs font-medium tracking-wide sm:inline-block"
                style={{ color: "var(--md-text-secondary)" }}
              >
                Manager Panel
              </span>
            </div>

            <div className="flex items-center gap-3">
              <ThemeToggle />
              <button
                type="button"
                onClick={onLogout}
                disabled={isBusy}
                className="md-btn inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60"
                style={{
                  backgroundColor: "var(--md-surface)",
                  borderColor: "var(--md-border)",
                  color: "var(--md-text-primary)",
                }}
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dashboard title, welcome message, and manager profile area */}
      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        <header className="md-enter flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <h1
                className="text-2xl font-semibold tracking-tight sm:text-3xl"
                style={{ color: "var(--md-text-primary)" }}
              >
                Dashboard
              </h1>
              <span
                className="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: "var(--md-blue-soft)",
                  borderColor: "var(--md-blue-border)",
                  color: "var(--md-blue)",
                }}
              >
                Preview
              </span>
            </div>
            <p
              className="text-sm leading-relaxed"
              style={{ color: "var(--md-text-secondary)" }}
            >
              Welcome back, {firstName}. Here is an overview of your academic
              coordination workspace.
            </p>
          </div>

          <div
            className="md-card flex items-center gap-3 self-start rounded-xl px-3.5 py-2.5 sm:self-auto"
            aria-label="Authenticated manager profile"
          >
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={displayName}
                className="h-9 w-9 shrink-0 rounded-full border object-cover"
                style={{ borderColor: "var(--md-border-hover)" }}
                referrerPolicy="no-referrer"
              />
            ) : (
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold"
                style={{
                  backgroundColor: "var(--md-blue-soft)",
                  borderColor: "var(--md-blue-border)",
                  color: "var(--md-blue)",
                }}
                aria-hidden="true"
              >
                {getInitials(displayName)}
              </div>
            )}

            <div className="min-w-0">
              <p
                className="truncate text-sm font-medium leading-tight"
                style={{ color: "var(--md-text-primary)" }}
              >
                {displayName}
              </p>
              <p
                className="truncate text-xs leading-tight mt-0.5"
                style={{ color: "var(--md-text-muted)" }}
              >
                {user?.email ?? "No email available"}
              </p>
            </div>
          </div>
        </header>
      </div>
    </>
  );
}
