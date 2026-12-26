import { Router } from "express";
import { PERMISSIONS } from "../config/permissions";
import {
  handleCreateDepartment,
  handleCreateDivision,
  handleCreateSubject,
  handleDeleteDepartment,
  handleDeleteDivision,
  handleDeleteSubject,
  handleGetAcademicsMeta,
  handleGetDepartmentById,
  handleGetDivisionById,
  handleListDepartments,
  handleListDivisions,
  handleListSubjects,
  handleUpdateDepartment,
  handleUpdateDivision,
  handleUpdateSubject,
} from "../controllers/academics.controller";
import { authenticateRequest } from "../middleware/auth.middleware";
import { requirePermission } from "../middleware/authorize.middleware";

const requireManagerRead = requirePermission(PERMISSIONS.ANALYTICS_ACADEMIC_VIEW);

export const departmentRouter = Router();
departmentRouter.use(authenticateRequest, requireManagerRead);
departmentRouter.get("/meta", handleGetAcademicsMeta);
departmentRouter.get("/", handleListDepartments);
departmentRouter.get("/:departmentId", handleGetDepartmentById);
departmentRouter.post("/", handleCreateDepartment);
departmentRouter.patch("/:departmentId", handleUpdateDepartment);
departmentRouter.delete("/:departmentId", handleDeleteDepartment);

export const divisionRouter = Router();
divisionRouter.use(authenticateRequest, requireManagerRead);
divisionRouter.get("/", handleListDivisions);
divisionRouter.get("/:divisionId", handleGetDivisionById);
divisionRouter.post("/", handleCreateDivision);
divisionRouter.patch("/:divisionId", handleUpdateDivision);
divisionRouter.delete("/:divisionId", handleDeleteDivision);

export const subjectRouter = Router();
subjectRouter.use(authenticateRequest, requireManagerRead);
subjectRouter.get("/", handleListSubjects);
subjectRouter.post("/", handleCreateSubject);
subjectRouter.patch("/:subjectId", handleUpdateSubject);
subjectRouter.delete("/:subjectId", handleDeleteSubject);
