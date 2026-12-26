import type { NextFunction, Request, Response } from "express";
import { DatabaseConnectionError } from "../config/prisma";
import {
  AuthError,
  extractBearerToken,
  resolveAcadlyUser,
  verifySupabaseAccessToken,
} from "../services/auth.service";

/**
 * Verifies the incoming Supabase access token and attaches the server-resolved
 * Acadly user identity to `req.auth`.
 *
 * Security notes:
 * - Reads the token strictly from the `Authorization: Bearer <token>` header.
 * - Never trusts user IDs, emails, or roles supplied by the frontend.
 * - Role-based permissions are intentionally deferred to subsequent phases.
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
        code: "INTERNAL_AUTH_ERROR",
        message: "An unexpected error occurred while verifying authentication.",
      },
    });
  }
}
