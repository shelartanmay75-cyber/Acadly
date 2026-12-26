import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import {
  departmentRouter,
  divisionRouter,
  subjectRouter,
} from "./routes/academics.routes";
import assignmentRouter from "./routes/assignment.routes";
import authRouter from "./routes/auth.routes";
import dashboardRouter from "./routes/dashboard.routes";
import examinationRouter from "./routes/examination.routes";
import resourceRouter from "./routes/resource.routes";
import roleRouter from "./routes/role.routes";
import studentRouter from "./routes/student.routes";
import timetableRouter from "./routes/timetable.routes";

function getAllowedOrigins(): Set<string> {
  const configured = (process.env.FRONTEND_URL ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return new Set(configured);
}

/**
 * Creates the Express application with public health check and authenticated
 * session verification routes.
 */
export function createApp(): express.Express {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization,Content-Type");
      res.setHeader("Access-Control-Allow-Credentials", "true");
    }

    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  });

  app.use(express.json({ limit: "1mb" }));

  // Public health endpoint (must remain accessible without authentication).
  app.get("/api/health", (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      data: { status: "ok", service: "acadly-backend" },
    });
  });

  // Authentication lifecycle routes.
  app.use("/api/auth", authRouter);

  // Manager-only student pre-registration & CSV import routes.
  app.use("/api/students", studentRouter);

  // Super Admin role assignment routes (self-promotion forbidden).
  app.use("/api/roles", roleRouter);

  // Scoped Manager Dashboard statistics & overview endpoint.
  app.use("/api/dashboard", dashboardRouter);

  // Department, Division & Subject management routes.
  app.use("/api/departments", departmentRouter);
  app.use("/api/divisions", divisionRouter);
  app.use("/api/subjects", subjectRouter);

  // Centralised assignment creation, listing & publishing routes.
  app.use("/api/assignments", assignmentRouter);

  // Scoped weekly timetable management routes.
  app.use("/api/timetable", timetableRouter);

  // Scoped CA & examination management routes.
  app.use("/api/examinations", examinationRouter);

  // Scoped academic resource library & private storage routes.
  app.use("/api/resources", resourceRouter);

  // 404 handler for unknown routes.
  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "Requested endpoint does not exist.",
      },
    });
  });

  // Centralised error handler (never leaks internal stack traces or secrets).
  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      if (err instanceof SyntaxError && "status" in err) {
        res.status(400).json({
          success: false,
          error: {
            code: "INVALID_JSON",
            message: "Request body contains invalid JSON.",
          },
        });
        return;
      }

      res.status(500).json({
        success: false,
        error: {
          code: "INTERNAL_SERVER_ERROR",
          message: "An unexpected server error occurred.",
        },
      });
    }
  );

  return app;
}

export default createApp();
