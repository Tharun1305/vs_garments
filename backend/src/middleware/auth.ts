import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export type UserRole = "admin" | "sync_agent";

export interface AuthenticatedUser {
  username: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export function signSessionToken(user: AuthenticatedUser): string {
  return jwt.sign(user, env.jwtSecret, { expiresIn: "8h" });
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Authentication required",
      errorTa: "அனுமதி தேவை. முதலில் உள்நுழையவும்.",
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as AuthenticatedUser;
    if (!decoded || !decoded.username || !decoded.role) {
      res.status(401).json({
        error: "Invalid authentication token",
        errorTa: "தவறான உள்நுழைவு அடையாளம்.",
      });
      return;
    }
    req.user = { username: decoded.username, role: decoded.role };
    next();
  } catch {
    res.status(401).json({
      error: "Session expired or invalid token",
      errorTa: "அமர்வு முடிவடைந்தது. மீண்டும் உள்நுழையவும்.",
    });
  }
}

export function requireRole(allowedRoles: UserRole[]) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      res.status(401).json({
        error: "Authentication required",
        errorTa: "அனுமதி தேவை.",
      });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: "Insufficient permissions. Admin role required.",
        errorTa: "இந்த செயலுக்கு நிர்வாகி (Admin) அனுமதி தேவை.",
      });
      return;
    }
    next();
  };
}
