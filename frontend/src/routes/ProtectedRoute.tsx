import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AuthSkeleton } from "../components/common/AuthSkeleton";
import { useAuth } from "../context/AuthContext";

/**
 * Basic authentication-only route guard (no role checks).
 * Shows a skeleton handoff while restoring the session to avoid premature
 * redirects on browser refresh, and redirects unauthenticated users to /login.
 *
 * NOTE: Frontend route guards improve UX only; backend APIs independently
 * verify every request's Supabase access token.
 */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <AuthSkeleton label="Verifying session" />;
  }

  if (status === "unauthenticated") {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
