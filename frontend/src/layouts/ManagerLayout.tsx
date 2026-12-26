import { useCallback, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { ManagerSidebar } from "../components/layout/ManagerSidebar";
import { ManagerTopBar } from "../components/layout/ManagerTopBar";
import { findActiveManagerNavItem } from "../config/managerNav";
import { useAuth } from "../context/AuthContext";
import "./manager-shell.css";

const SIDEBAR_STORAGE_KEY = "acadly-manager-sidebar-collapsed";

function readSidebarPreference(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function ManagerLayout() {
  const { user, logout, isBusy } = useAuth();
  const { pathname } = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    readSidebarPreference
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);

  const activeItem = findActiveManagerNavItem(pathname);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SIDEBAR_STORAGE_KEY,
        String(sidebarCollapsed)
      );
    } catch {
      // Ignore storage quota/privacy mode failures.
    }
  }, [sidebarCollapsed]);

  const handleToggleDesktopSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  const handleCloseMobileSidebar = useCallback(() => {
    setMobileSidebarOpen(false);
  }, []);

  const handleConfirmLogout = useCallback(async () => {
    await logout();
    setLogoutDialogOpen(false);
  }, [logout]);

  return (
    <div className="mgr-shell flex min-h-screen w-full">
      <ManagerSidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={handleCloseMobileSidebar}
        onLogoutClick={() => setLogoutDialogOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <ManagerTopBar
          activeItem={activeItem}
          sidebarCollapsed={sidebarCollapsed}
          onToggleDesktopSidebar={handleToggleDesktopSidebar}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          user={user}
          onLogoutClick={() => setLogoutDialogOpen(true)}
        />

        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
      </div>

      <ConfirmDialog
        open={logoutDialogOpen}
        title="Sign out of Acadly?"
        description="You will need to sign in again with your institutional Google account to access the Manager Panel."
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        danger
        isBusy={isBusy}
        onCancel={() => setLogoutDialogOpen(false)}
        onConfirm={() => void handleConfirmLogout()}
      />
    </div>
  );
}

export default ManagerLayout;
