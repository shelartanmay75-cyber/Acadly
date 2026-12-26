import { Router } from "express";
import { PERMISSIONS } from "../config/permissions";
import {
  handleArchiveAssignment,
  handleCreateAssignment,
  handleDeleteAssignment,
  handleGetAssignmentOptions,
  handleListAssignments,
  handlePublishAssignment,
  handleUpdateAssignment,
  handleUpdateAssignmentDeadline,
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
assignmentRouter.patch(
  "/:assignmentId",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleUpdateAssignment
);
assignmentRouter.patch(
  "/:assignmentId/deadline",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleUpdateAssignmentDeadline
);
assignmentRouter.post(
  "/:assignmentId/archive",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleArchiveAssignment
);
assignmentRouter.delete(
  "/:assignmentId",
  requirePermission(PERMISSIONS.ASSIGNMENT_MANAGE),
  handleDeleteAssignment
);

export default assignmentRouter;
