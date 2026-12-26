import { Router } from "express";
import { PERMISSIONS } from "../config/permissions";
import {
  handleCancelExamination,
  handleCreateExamination,
  handleDeleteExamination,
  handleGetExamination,
  handleGetExaminationOptions,
  handleListExaminations,
  handleRestoreExamination,
  handleUpdateExamination,
} from "../controllers/examination.controller";
import { authenticateRequest } from "../middleware/auth.middleware";
import { requirePermission } from "../middleware/authorize.middleware";

const examinationRouter = Router();

examinationRouter.use(authenticateRequest);

examinationRouter.get(
  "/options",
  requirePermission(PERMISSIONS.EXAMINATION_MANAGE),
  handleGetExaminationOptions
);
examinationRouter.get(
  "/",
  requirePermission(PERMISSIONS.EXAMINATION_READ),
  handleListExaminations
);
examinationRouter.get(
  "/:examId",
  requirePermission(PERMISSIONS.EXAMINATION_READ),
  handleGetExamination
);
examinationRouter.post(
  "/",
  requirePermission(PERMISSIONS.EXAMINATION_MANAGE),
  handleCreateExamination
);
examinationRouter.patch(
  "/:examId",
  requirePermission(PERMISSIONS.EXAMINATION_MANAGE),
  handleUpdateExamination
);
examinationRouter.post(
  "/:examId/cancel",
  requirePermission(PERMISSIONS.EXAMINATION_MANAGE),
  handleCancelExamination
);
examinationRouter.post(
  "/:examId/restore",
  requirePermission(PERMISSIONS.EXAMINATION_MANAGE),
  handleRestoreExamination
);
examinationRouter.delete(
  "/:examId",
  requirePermission(PERMISSIONS.EXAMINATION_MANAGE),
  handleDeleteExamination
);

export default examinationRouter;
