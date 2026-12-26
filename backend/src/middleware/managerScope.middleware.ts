import { PERMISSIONS } from "../config/permissions";
import { requirePermission } from "./authorize.middleware";

/**
 * Restricts an endpoint to authenticated users holding active Manager or
 * Super Admin authority via the centralised RBAC permission matrix.
 * Students and unauthenticated callers are rejected.
 */
export const requireManagerAuthority = requirePermission(
  PERMISSIONS.STUDENT_MANAGE
);
