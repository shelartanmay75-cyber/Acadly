import type { NextFunction, Request, Response } from "express";
import { hasAnyManagerAuthority } from "../services/managerScope.service";

/**
 * Restricts an endpoint to authenticated users holding active Manager or
 * Super Admin authority. Students and unauthenticated callers are rejected.
 */
export function requireManagerAuthority(
  req: Request,
  res: Response,
  next: NextFunction
): void {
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

  if (!hasAnyManagerAuthority(req.auth)) {
    res.status(403).json({
      success: false,
      error: {
        code: "FORBIDDEN",
        message:
          "Only authorised academic managers can perform student registration operations.",
      },
    });
    return;
  }

  next();
}
