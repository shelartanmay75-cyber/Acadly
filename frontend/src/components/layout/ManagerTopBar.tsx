import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  UserCircle2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { ManagerNavItem } from "../../config/managerNav";
import type { BackendUserProfile } from "../../services/api";
import { DropdownMenu } from "../common/DropdownMenu";
import { IconButton } from "../common/IconButton";
import { ThemeToggle } from "../common/ThemeToggle";

interface ManagerTopBarProps {
  activeItem: ManagerNavItem;
  sidebarCollapsed: boolean;
  onToggleDesktopSidebar: () => void;
  onOpenMobileSidebar: () => void;
  user: BackendUserProfile | null;
  onLogoutClick: () => void;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  if (parts.length === 0) return "M";
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("");
}

export function ManagerTopBar({
  activeItem,
  sidebarCollapsed,
  onToggleDesktopSidebar,
  onOpenMobileSidebar,
  user,
  onLogoutClick,
}: ManagerTopBarProps) {
  const navigate = useNavigate();
  const displayName = user?.fullName?.trim() || "Academic Manager";

  return (
    <header
      className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b px-4 sm:px-6 lg:px-8"
      style={{
        backgroundColor: "var(--mgr-bg)",
        borderColor: "var(--mgr-border)",
      }}
    >
      {/* Left: sidebar toggles + breadcrumb/title */}
      <div className="flex min-w-0 items-center gap-2.5">
        {/* Mobile drawer button */}
        <IconButton
          label="Open navigation menu"
          size="sm"
          className="lg:hidden"
          onClick={onOpenMobileSidebar}
        >
          <Menu className="h-4 w-4" />
        </IconButton>

        {/* Desktop collapse/expand toggle */}
        <IconButton
          label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          size="sm"
          className="hidden lg:inline-flex"
          onClick={onToggleDesktopSidebar}
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </IconButton>

        <span
          className="hidden h-4 w-px sm:inline-block"
          style={{ backgroundColor: "var(--mgr-border)" }}
          aria-hidden="true"
        />

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
          <span
            className="hidden truncate text-xs sm:inline"
            style={{ color: "var(--mgr-text-muted)" }}
          >
            Manager
          </span>
          <span
            className="hidden text-xs sm:inline"
            style={{ color: "var(--mgr-text-muted)" }}
            aria-hidden="true"
          >
            /
          </span>
          <span
            className="truncate text-sm font-medium tracking-tight"
            style={{ color: "var(--mgr-text-primary)" }}
          >
            {activeItem.label}
          </span>
        </nav>
      </div>

      {/* Right: search entry (visual only), notifications (visual only), theme toggle, profile menu */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        {/* Visual-only search trigger */}
        <button
          type="button"
          disabled
          title="Search (coming in a future update)"
          aria-label="Search (visual placeholder)"
          className="hidden h-8 w-44 cursor-default items-center justify-between rounded-lg border px-2.5 text-xs md:flex lg:w-52"
          style={{
            backgroundColor: "var(--mgr-surface-subtle)",
            borderColor: "var(--mgr-border)",
            color: "var(--mgr-text-muted)",
          }}
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span>Search…</span>
          </span>
          <kbd
            className="rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none"
            style={{
              backgroundColor: "var(--mgr-surface)",
              borderColor: "var(--mgr-border)",
              color: "var(--mgr-text-muted)",
            }}
          >
            ⌘K
          </kbd>
        </button>

        {/* Visual-only notification trigger */}
        <IconButton
          label="Notifications (coming soon)"
          size="sm"
          disabled
          className="opacity-80"
        >
          <Bell className="h-4 w-4" strokeWidth={1.8} />
          <span
            className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: "var(--mgr-rose)" }}
            aria-hidden="true"
          />
        </IconButton>

        {/* Existing ThemeToggle with squash animation */}
        <ThemeToggle />

        {/* Profile dropdown menu */}
        <DropdownMenu
          trigger={({ isOpen, toggle }) => (
            <button
              type="button"
              onClick={toggle}
              aria-haspopup="menu"
              aria-expanded={isOpen}
              aria-label="Open manager profile menu"
              className="mgr-press flex h-9 cursor-pointer items-center gap-2 rounded-lg border pl-1.5 pr-2 transition-colors hover:bg-[var(--mgr-surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mgr-blue)]"
              style={{
                backgroundColor: "var(--mgr-surface)",
                borderColor: "var(--mgr-border)",
              }}
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={displayName}
                  className="h-6 w-6 rounded-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold"
                  style={{
                    backgroundColor: "var(--mgr-blue-soft)",
                    color: "var(--mgr-blue)",
                  }}
                >
                  {getInitials(displayName)}
                </span>
              )}
              <span
                className="hidden max-w-[110px] truncate text-xs font-medium sm:inline"
                style={{ color: "var(--mgr-text-primary)" }}
              >
                {displayName.split(/\s+/)[0]}
              </span>
              <ChevronDown
                className="h-3.5 w-3.5 transition-transform"
                style={{
                  color: "var(--mgr-text-muted)",
                  transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                }}
              />
            </button>
          )}
          header={
            <div className="min-w-0">
              <p
                className="truncate text-xs font-semibold"
                style={{ color: "var(--mgr-text-primary)" }}
              >
                {displayName}
              </p>
              <p
                className="truncate text-[11px] mt-0.5"
                style={{ color: "var(--mgr-text-muted)" }}
              >
                {user?.email ?? "Manager account"}
              </p>
            </div>
          }
          items={[
            {
              id: "profile",
              label: "Profile",
              icon: <UserCircle2 className="h-3.5 w-3.5" />,
              onSelect: () => navigate("/manager/profile"),
            },
            {
              id: "settings",
              label: "Settings",
              icon: <Settings className="h-3.5 w-3.5" />,
              onSelect: () => navigate("/manager/settings"),
            },
            {
              id: "logout",
              label: "Sign out",
              icon: <LogOut className="h-3.5 w-3.5" />,
              danger: true,
              onSelect: onLogoutClick,
            },
          ]}
        />
      </div>
    </header>
  );
}
