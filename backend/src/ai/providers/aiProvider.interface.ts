import { z } from "zod";
import type { ProviderId } from "../../config/env.js";

export type SupportedLang = "en" | "ta";
export type DetectedLang = "en" | "ta" | "mixed" | "unknown";

export type TranslationContext =
  | "attendance"
  | "payroll"
  | "employee_management"
  | "leave_management"
  | "reports"
  | "biometric_devices"
  | "general";

export interface AITranslateInput {
  text: string;
  sourceLang: SupportedLang | "auto";
  targetLang: SupportedLang;
  context: TranslationContext;
  simpleTamil?: boolean;
}

export interface AITranslateResult {
  translatedText: string;
  detectedSourceLang: SupportedLang | "mixed";
  providerId: ProviderId;
  model: string;
  usage: TokenUsage;
  latencyMs: number;
}

export interface AIDetectInput {
  text: string;
}

export interface AIDetectResult {
  language: DetectedLang;
  confidence: number;
  providerId: ProviderId;
  model: string;
  usage: TokenUsage;
  latencyMs: number;
}

export interface AISimplifyInput {
  text: string;
  targetLang: SupportedLang;
  context: TranslationContext;
}

export interface AISimplifyResult {
  simplifiedText: string;
  providerId: ProviderId;
  model: string;
  usage: TokenUsage;
  latencyMs: number;
}

export interface AIExplainInput {
  message: string;
  targetLang: SupportedLang;
  context: TranslationContext;
}

export interface AIExplainResult {
  explanation: string;
  actionSummary: string;
  providerId: ProviderId;
  model: string;
  usage: TokenUsage;
  latencyMs: number;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ProviderUsageStats {
  providerId: ProviderId;
  providerName: string;
  model: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string | null;
  avgLatencyMs: number;
}

export interface ProviderTestResult {
  providerId: ProviderId;
  success: boolean;
  status: "connected" | "error" | "not_configured";
  model: string;
  latencyMs: number;
  sampleOutput?: string;
  errorMessage?: string;
}

export interface AIProvider {
  readonly id: ProviderId;
  readonly name: string;
  isConfigured(): boolean;
  getModel(): string;
  setModel(model: string): void;
  translate(input: AITranslateInput): Promise<AITranslateResult>;
  detectLanguage(input: AIDetectInput): Promise<AIDetectResult>;
  simplifyText(input: AISimplifyInput): Promise<AISimplifyResult>;
  explainMessage(input: AIExplainInput): Promise<AIExplainResult>;
  getUsage(): ProviderUsageStats;
  testConnection(): Promise<ProviderTestResult>;
}

// Strict runtime validation schemas for external AI JSON outputs
export const TranslateOutputSchema = z.object({
  translatedText: z.string().trim().min(1).max(4000),
  detectedSourceLang: z.enum(["en", "ta", "mixed"]).default("en"),
});

export const DetectOutputSchema = z.object({
  language: z.enum(["en", "ta", "mixed", "unknown"]),
  confidence: z.number().min(0).max(1),
});

export const SimplifyOutputSchema = z.object({
  simplifiedText: z.string().trim().min(1).max(4000),
});

export const ExplainOutputSchema = z.object({
  explanation: z.string().trim().min(1).max(4000),
  actionSummary: z.string().trim().min(1).max(1000),
});

export function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("AI response did not contain valid JSON");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}
