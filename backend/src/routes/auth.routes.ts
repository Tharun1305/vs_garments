import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import {
  requireAuth,
  signSessionToken,
  type AuthenticatedRequest,
  type UserRole,
} from "../middleware/auth.js";
import { authRateLimiter } from "../middleware/rateLimiter.js";

export const authRouter = Router();

const LoginSchema = z.object({
  username: z.string().trim().min(1).max(80),
  password: z.string().min(1).max(200),
});

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

authRouter.post("/login", authRateLimiter, (req, res, next) => {
  try {
    const { username, password } = LoginSchema.parse(req.body);
    let matchedRole: UserRole | null = null;

    if (
      safeCompare(username, env.adminUsername) &&
      safeCompare(password, env.adminPassword)
    ) {
      matchedRole = "admin";
    } else if (
      safeCompare(username, env.hrStaffUsername) &&
      safeCompare(password, env.hrStaffPassword)
    ) {
      matchedRole = "hr_staff";
    }

    if (!matchedRole) {
      res.status(401).json({
        error: "Invalid username or password",
        errorTa: "தவறான பயனர் பெயர் அல்லது கடவுச்சொல்.",
      });
      return;
    }

    const token = signSessionToken({ username, role: matchedRole });
    res.json({
      token,
      user: {
        username,
        role: matchedRole,
      },
      expiresIn: "8h",
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});
