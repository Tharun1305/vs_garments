import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AllProvidersFailedError } from "../ai/ai.service.js";

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Invalid request parameters",
      errorTa: "தவறான உள்ளீட்டு விவரங்கள்.",
      details: err.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    });
    return;
  }

  if (err instanceof AllProvidersFailedError) {
    res.status(503).json({
      error:
        "All configured AI language providers failed or are unavailable right now. Please check AI Language Settings or try again shortly.",
      errorTa:
        "தற்போது அனைத்து AI மொழிச் சேவைகளும் பதிலளிக்கவில்லை. AI மொழி அமைப்புகளைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
      attempts: err.attempts,
    });
    return;
  }

  const message =
    err instanceof Error ? err.message : "Unexpected internal server error";
  console.error("[Server Error]", message);

  res.status(500).json({
    error: message,
    errorTa: "சேவையகத்தில் பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.",
  });
}
