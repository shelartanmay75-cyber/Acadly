import { Router } from "express";
import { PERMISSIONS } from "../config/permissions";
import {
  handleCreateTimetable,
  handleDeleteTimetable,
  handleGetTimetableOptions,
  handleListTimetable,
  handleUpdateTimetable,
} from "../controllers/timetable.controller";
import { authenticateRequest } from "../middleware/auth.middleware";
import { requirePermission } from "../middleware/authorize.middleware";

const timetableRouter = Router();

timetableRouter.use(authenticateRequest);

timetableRouter.get(
  "/options",
  requirePermission(PERMISSIONS.TIMETABLE_MANAGE),
  handleGetTimetableOptions
);
timetableRouter.get(
  "/",
  requirePermission(PERMISSIONS.TIMETABLE_READ),
  handleListTimetable
);
timetableRouter.post(
  "/",
  requirePermission(PERMISSIONS.TIMETABLE_MANAGE),
  handleCreateTimetable
);
timetableRouter.patch(
  "/:entryId",
  requirePermission(PERMISSIONS.TIMETABLE_MANAGE),
  handleUpdateTimetable
);
timetableRouter.delete(
  "/:entryId",
  requirePermission(PERMISSIONS.TIMETABLE_MANAGE),
  handleDeleteTimetable
);

export default timetableRouter;
