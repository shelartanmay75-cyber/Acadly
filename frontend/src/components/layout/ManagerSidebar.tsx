import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { X } from "lucide-react";
import {
  MANAGER_NAV_SECTIONS,
  type ManagerNavItem,
} from "../../config/managerNav";
import { BrandMark } from "../common/BrandMark";
import { IconButton } from "../common/IconButton";

interface ManagerSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onLogoutClick: () => void;
}

interface ActivePillMetrics {
  top: number;
  height: number;
  visible: boolean;
}

function SidebarContent({
  collapsed,
  isMobile,
  onNavigate,
  onCloseMobile,
  onLogoutClick,
}: {
  collapsed: boolean;
  isMobile: boolean;
  onNavigate?: () => void;
  onCloseMobile?: () => void;
  onLogoutClick: () => void;
}) {
  const { pathname } = useLocation();
  const navRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [pill, setPill] = useState<ActivePillMetrics>({
    top: 0,
    height: 36,
    visible: false,
  });

  const effectiveCollapsed = isMobile ? false : collapsed;

  // Measure active link position for smooth tap-pill glide transition.
  useLayoutEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;

    const normalized = pathname.replace(/\/+$/, "") || "/";
    let activeKey: string | null = null;

    for (const section of MANAGER_NAV_SECTIONS) {
      for (const item of section.items) {
        if (!item.path) continue;
        const matches = item.end
          ? normalized === item.path
          : normalized === item.path || normalized.startsWith(`${item.path}/`);
        if (matches) {
          activeKey = item.id;
          break;
        }
      }
      if (activeKey) break;
    }

    const activeEl = activeKey ? itemRefs.current[activeKey] : null;
    if (!activeEl) {
      setPill((prev) => ({ ...prev, visible: false }));
      return;
    }

    const navRect = navEl.getBoundingClientRect();
    const itemRect = activeEl.getBoundingClientRect();

    setPill({
      top: itemRect.top - navRect.top + navEl.scrollTop,
      height: itemRect.height,
      visible: true,
    });
  }, [pathname, effectiveCollapsed]);

  const renderNavItem = (item: ManagerNavItem) => {
    const Icon = item.icon;
    const isLogout = item.action === "logout";

    const itemClasses = `mgr-press group relative flex h-9 w-full items-center rounded-lg text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mgr-blue)] ${
      effectiveCollapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
    }`;

    const tooltip = effectiveCollapsed ? (
      <span
        role="tooltip"
        className="mgr-nav-tooltip pointer-events-none absolute left-[calc(100%+14px)] top-1/2 z-50 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium shadow-lg"
        style={{
          backgroundColor: "var(--mgr-surface)",
          borderColor: "var(--mgr-border-hover)",
          color: "var(--mgr-text-primary)",
        }}
      >
        {item.label}
      </span>
    ) : null;

    if (isLogout) {
      return (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              onLogoutClick();
            }}
            aria-label={effectiveCollapsed ? item.label : undefined}
            title={effectiveCollapsed ? item.label : undefined}
            className={`${itemClasses} cursor-pointer hover:bg-[var(--mgr-rose-soft)]`}
            style={{ color: "var(--mgr-text-secondary)" }}
          >
            <Icon
              className="h-4 w-4 shrink-0 transition-colors group-hover:text-[var(--mgr-rose)]"
              strokeWidth={1.8}
            />
            {!effectiveCollapsed && (
              <span className="truncate transition-colors group-hover:text-[var(--mgr-rose)]">
                {item.label}
              </span>
            )}
            {tooltip}
          </button>
        </li>
      );
    }

    return (
      <li key={item.id}>
        <NavLink
          ref={(node) => {
            itemRefs.current[item.id] = node;
          }}
          to={item.path!}
          end={item.end}
          onClick={onNavigate}
          aria-label={effectiveCollapsed ? item.label : undefined}
          title={effectiveCollapsed ? item.label : undefined}
          className={itemClasses}
          style={({ isActive }) => ({
            color: isActive
              ? "var(--mgr-text-primary)"
              : "var(--mgr-text-secondary)",
          })}
        >
          {({ isActive }) => (
            <>
              {isActive && effectiveCollapsed && (
                <span
                  className="absolute inset-0 rounded-lg border"
                  style={{
                    backgroundColor: "var(--mgr-blue-soft)",
                    borderColor: "var(--mgr-blue-border)",
                  }}
                  aria-hidden="true"
                />
              )}
              <Icon
                className="relative z-10 h-4 w-4 shrink-0 transition-colors"
                strokeWidth={isActive ? 2.1 : 1.75}
                style={{
                  color: isActive ? "var(--mgr-blue)" : undefined,
                }}
              />
              {!effectiveCollapsed && (
                <span className="relative z-10 truncate">{item.label}</span>
              )}
              {tooltip}
            </>
          )}
        </NavLink>
      </li>
    );
  };

  return (
    <div
      className="flex h-full flex-col border-r"
      style={{
        backgroundColor: "var(--mgr-surface-subtle)",
        borderColor: "var(--mgr-border)",
      }}
    >
      {/* Brand Header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b ${
          effectiveCollapsed ? "justify-center px-2" : "justify-between px-4"
        }`}
        style={{ borderColor: "var(--mgr-border)" }}
      >
        <div className="min-w-0">
          <BrandMark compact={effectiveCollapsed} />
          {!effectiveCollapsed && (
            <p
              className="mt-0.5 truncate pl-[42px] text-[10px] font-medium tracking-wide"
              style={{ color: "var(--mgr-text-muted)" }}
            >
              Your College. In Sync.
            </p>
          )}
        </div>

        {isMobile && onCloseMobile && (
          <IconButton label="Close navigation" size="sm" onClick={onCloseMobile}>
            <X className="h-4 w-4" />
          </IconButton>
        )}
      </div>

      {/* Navigation Sections */}
      <nav
        ref={navRef}
        aria-label="Manager navigation"
        className={`relative flex-1 px-3 py-4 ${
          effectiveCollapsed ? "overflow-visible" : "overflow-y-auto"
        }`}
      >
        {/* Sliding active tap-pill indicator (expanded & mobile) */}
        {!effectiveCollapsed && (
          <div
            aria-hidden="true"
            className="mgr-active-pill pointer-events-none absolute left-3 right-3 rounded-lg border"
            style={{
              top: 0,
              height: pill.height,
              transform: `translateY(${pill.top}px)`,
              opacity: pill.visible ? 1 : 0,
              backgroundColor: "var(--mgr-blue-soft)",
              borderColor: "var(--mgr-blue-border)",
            }}
          />
        )}

        <div className="relative z-10 space-y-5">
          {MANAGER_NAV_SECTIONS.map((section, sectionIdx) => (
            <div key={section.id}>
              {!effectiveCollapsed ? (
                <p
                  className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]"
                  style={{ color: "var(--mgr-text-muted)" }}
                >
                  {section.label}
                </p>
              ) : (
                sectionIdx > 0 && (
                  <div
                    className="mx-auto mb-3 h-px w-6"
                    style={{ backgroundColor: "var(--mgr-border)" }}
                    aria-hidden="true"
                  />
                )
              )}

              <ul className="space-y-1">
                {section.items.map(renderNavItem)}
              </ul>
            </div>
          ))}
        </div>
      </nav>
    </div>
  );
}

export function ManagerSidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
  onLogoutClick,
}: ManagerSidebarProps) {
  const { pathname } = useLocation();
  const prevPathRef = useRef(pathname);

  // Close mobile drawer automatically when navigating to a new route.
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      if (mobileOpen) {
        onCloseMobile();
      }
    }
  }, [pathname, mobileOpen, onCloseMobile]);

  // Prevent background scrolling and support Escape while mobile drawer is open.
  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseMobile();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        data-collapsed={collapsed}
        className="mgr-sidebar sticky top-0 z-40 hidden h-screen shrink-0 lg:block"
      >
        <SidebarContent
          collapsed={collapsed}
          isMobile={false}
          onLogoutClick={onLogoutClick}
        />
      </aside>

      {/* Mobile overlay drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Manager navigation drawer"
        >
          <div
            className="mgr-backdrop fixed inset-0"
            style={{ backgroundColor: "var(--mgr-overlay)" }}
            onClick={onCloseMobile}
          />
          <aside className="mgr-drawer-panel relative z-10 h-full w-[264px] max-w-[85vw] shadow-2xl shadow-black/40">
            <SidebarContent
              collapsed={false}
              isMobile
              onNavigate={onCloseMobile}
              onCloseMobile={onCloseMobile}
              onLogoutClick={onLogoutClick}
            />
          </aside>
        </div>
      )}
    </>
  );
}
