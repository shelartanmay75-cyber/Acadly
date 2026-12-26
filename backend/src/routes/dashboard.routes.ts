import { Router } from "express";
import { PERMISSIONS } from "../config/permissions";
import { handleGetManagerDashboard } from "../controllers/dashboard.controller";
import { authenticateRequest } from "../middleware/auth.middleware";
import { requirePermission } from "../middleware/authorize.middleware";

const dashboardRouter = Router();

dashboardRouter.use(authenticateRequest);

// Scoped Manager Dashboard endpoint (students denied with 403).
dashboardRouter.get(
  "/manager",
  requirePermission(PERMISSIONS.ANALYTICS_ACADEMIC_VIEW),
  handleGetManagerDashboard
);

export default dashboardRouter;
