import type { NextFunction, Request, Response } from "express";
import {
  AuthError,
  extractBearerToken,
  resolveAcadlyUser,
  verifySupabaseAccessToken,
} from "../services/auth.service";

/**
 * Verifies the incoming Supabase access token and attaches the server-resolved
 * Acadly user identity and roles to `req.auth`.
 *
 * Role-based authorisation checks (Student / Manager / Super Admin / division
 * scopes) are intentionally handled separately in subsequent phases.
 */
export async function authenticateRequest(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    const identity = await verifySupabaseAccessToken(token);
    req.auth = await resolveAcadlyUser(identity);
    next();
  } catch (error) {
    if (error instanceof AuthError) {
      res.status(error.statusCode).json({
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
        code: "INTERNAL_AUTH_ERROR",
        message: "An unexpected error occurred while verifying authentication.",
      },
    });
  }
}
