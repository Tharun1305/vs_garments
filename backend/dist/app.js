import cors from "cors";
import express from "express";
import helmet from "helmet";
import { db } from "./config/database.js";
import { env } from "./config/env.js";
import { mongo } from "./config/mongo.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { aiRouter } from "./routes/ai.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import { biometricRouter } from "./routes/biometric.routes.js";
import { hrmsRouter } from "./routes/hrms.routes.js";
export function createApp() {
    const app = express();
    const allowedOrigins = env.frontendOrigin
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    const localOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
    app.use(helmet());
    app.use(cors({
        origin(origin, callback) {
            if (!origin) {
                callback(null, true);
                return;
            }
            if (allowedOrigins.includes(origin) ||
                (env.nodeEnv === "development" && localOriginPattern.test(origin))) {
                callback(null, true);
                return;
            }
            callback(new Error(`Origin ${origin} not allowed by CORS`));
        },
        credentials: false,
    }));
    app.use(express.json({ limit: "2mb" }));
    app.use(express.text({ type: ["text/plain", "text/csv"], limit: "2mb" }));
    app.use(requestLogger);
    const healthHandler = (_req, res) => {
        res.json({
            status: "ok",
            service: "vs-garments-hrms-backend",
            cacheBackend: db.getBackendType(),
            mongoBackend: mongo.getBackendType(),
            timestamp: new Date().toISOString(),
        });
    };
    app.get("/health", healthHandler);
    app.get("/api/health", healthHandler);
    app.use("/api/auth", authRouter);
    app.use("/api/ai", aiRouter);
    app.use("/api/biometric", biometricRouter);
    app.use("/api", hrmsRouter);
    app.use((_req, res) => {
        res.status(404).json({ error: "API route not found" });
    });
    app.use(errorHandler);
    return app;
}
