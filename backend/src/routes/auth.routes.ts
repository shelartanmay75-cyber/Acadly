import { Router } from "express";
import { getAuthenticatedUser } from "../controllers/auth.controller";
import { authenticateRequest } from "../middleware/auth.middleware";

const authRouter = Router();

// Protected endpoint returning the server-verified authenticated user.
authRouter.get("/me", authenticateRequest, getAuthenticatedUser);

export default authRouter;
