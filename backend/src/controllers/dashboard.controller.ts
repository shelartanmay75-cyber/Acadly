import type { Request, Response } from "express";
import { DatabaseConnectionError } from "../config/prisma";
import { getManagerDashboardData } from "../services/dashboard.service";

/**
 * Returns live scoped dashboard metrics, deadlines, and recent announcements
 * for the authenticated Manager or Super Admin.
 */
export async function handleGetManagerDashboard(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    res.status(401).json({
      success: false,
      error: {
        code: "MISSING_TOKEN",
        message: "Authentication required.",
      },
    });
    return;
  }

  try {
    const dashboard = await getManagerDashboardData(req.auth);
    res.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (error) {
    if (error instanceof DatabaseConnectionError) {
      res.status(503).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Unable to load dashboard data.",
      },
    });
  }
}
