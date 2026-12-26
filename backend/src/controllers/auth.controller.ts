import type { Request, Response } from "express";

/**
 * Returns the authenticated Acadly user profile derived strictly from the
 * verified Supabase access token and server-side database lookup.
 */
export function getAuthenticatedUser(req: Request, res: Response): void {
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

  res.status(200).json({
    success: true,
    data: {
      user: {
        id: req.auth.userId,
        email: req.auth.email,
        fullName: req.auth.fullName,
        avatarUrl: req.auth.avatarUrl,
        accountStatus: req.auth.accountStatus,
      },
    },
  });
}
