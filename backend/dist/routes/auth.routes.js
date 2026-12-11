import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAuth, signSessionToken, } from "../middleware/auth.js";
import { authRateLimiter } from "../middleware/rateLimiter.js";
export const authRouter = Router();
const LoginSchema = z.object({
    username: z.string().trim().min(1).max(80),
    password: z.string().min(1).max(200),
});
function safeCompare(a, b) {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length)
        return false;
    return crypto.timingSafeEqual(bufA, bufB);
}
authRouter.post("/login", authRateLimiter, (req, res, next) => {
    try {
        const { username, password } = LoginSchema.parse(req.body);
        const isAdmin = safeCompare(username, env.adminUsername) &&
            safeCompare(password, env.adminPassword);
        if (!isAdmin) {
            res.status(401).json({
                error: "Invalid admin username or password",
                errorTa: "தவறான நிர்வாகி பயனர் பெயர் அல்லது கடவுச்சொல்.",
            });
            return;
        }
        const token = signSessionToken({ username, role: "admin" });
        res.json({
            token,
            user: {
                username,
                role: "admin",
            },
            expiresIn: "8h",
        });
    }
    catch (err) {
        next(err);
    }
});
authRouter.post("/agent-login", authRateLimiter, (req, res, next) => {
    try {
        const { username, password } = LoginSchema.parse(req.body);
        if (!env.syncAgentPassword || env.syncAgentPassword.length < 12) {
            res.status(503).json({ error: "Sync agent credential not configured on server" });
            return;
        }
        const ok = safeCompare(username, env.syncAgentUsername) &&
            safeCompare(password, env.syncAgentPassword);
        if (!ok) {
            res.status(401).json({ error: "Invalid sync agent credentials" });
            return;
        }
        const token = signSessionToken({ username, role: "sync_agent" });
        res.json({
            token,
            user: { username, role: "sync_agent" },
            expiresIn: "8h",
        });
    }
    catch (err) {
        next(err);
    }
});
authRouter.get("/me", requireAuth, (req, res) => {
    res.json({ user: req.user });
});
