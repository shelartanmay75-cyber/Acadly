import { Router } from "express";
import { PERMISSIONS } from "../config/permissions";
import {
  handleCreateAssignment,
  handleGetAssignmentOptions,
  handleListAssignments,
  handlePublishAssignment,
} from "../controllers/assignment.controller";
import { authenticateRequest } from "../middleware/auth.middleware";
import { requirePermission } from "../middleware/authorize.middleware";

const assignmentRouter = Router();

assignmentRouter.use(authenticateRequest);

assignmentRouter.get(
  "/options",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleGetAssignmentOptions
);
assignmentRouter.get(
  "/",
  requirePermission(PERMISSIONS.ASSIGNMENT_READ),
  handleListAssignments
);
assignmentRouter.post(
  "/",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleCreateAssignment
);
assignmentRouter.post(
  "/:assignmentId/publish",
  requirePermission(PERMISSIONS.ASSIGNMENT_PUBLISH),
  handlePublishAssignment
);

export default assignmentRouter;
