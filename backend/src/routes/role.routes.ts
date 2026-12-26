import { Router } from "express";
import { PERMISSIONS } from "../config/permissions";
import { handleAssignRole } from "../controllers/role.controller";
import { authenticateRequest } from "../middleware/auth.middleware";
import { requirePermission } from "../middleware/authorize.middleware";

const roleRouter = Router();

roleRouter.use(authenticateRequest);

// Only authorised Super Admins (checked server-side + self-promotion denied).
roleRouter.post(
  "/assign",
  requirePermission(PERMISSIONS.ROLE_ASSIGN),
  handleAssignRole
);

export default roleRouter;
