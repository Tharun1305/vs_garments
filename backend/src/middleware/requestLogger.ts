import type { NextFunction, Request, Response } from "express";

/**
 * Logs API request metadata safely.
 * Never logs Authorization headers, API keys, or raw user message payloads.
 */
export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const start = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - start;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs}ms)`
    );
  });
  next();
}
