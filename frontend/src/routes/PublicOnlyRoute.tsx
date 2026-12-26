import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AuthSkeleton } from "../components/common/AuthSkeleton";
import { useAuth } from "../context/AuthContext";

interface RedirectState {
  from?: {
    pathname?: string;
    search?: string;
  };
}

export function getSafeRedirectPath(state: unknown, fallback = "/app"): string {
  if (!state || typeof state !== "object") {
    return fallback;
  }

  const from = (state as RedirectState).from;
  const pathname = from?.pathname;
  if (
    typeof pathname !== "string" ||
    !pathname.startsWith("/") ||
    pathname.startsWith("//") ||
    pathname === "/login" ||
    pathname === "/auth/callback"
  ) {
    return fallback;
  }

  const search = typeof from?.search === "string" ? from.search : "";
  return `${pathname}${search}`;
}

/**
 * Redirects already-authenticated users away from login routes without
 * flashing the login screen during session restoration.
 */
export function PublicOnlyRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <AuthSkeleton label="Restoring session" />;
  }

  if (status === "authenticated") {
    return <Navigate to={getSafeRedirectPath(location.state)} replace />;
  }

  return <Outlet />;
}
