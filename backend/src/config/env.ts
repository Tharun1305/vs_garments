import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export type ProviderId = "openai" | "gemini" | "grok";

const VALID_PROVIDERS: ProviderId[] = ["openai", "gemini", "grok"];

function parsePriority(raw?: string): ProviderId[] {
  if (!raw) return ["openai", "gemini", "grok"];
  const list = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is ProviderId =>
      VALID_PROVIDERS.includes(s as ProviderId)
    );
  const unique = Array.from(new Set(list));
  for (const p of VALID_PROVIDERS) {
    if (!unique.includes(p)) unique.push(p);
  }
  return unique;
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || "development",
  frontendOrigin: process.env.FRONTEND_ORIGIN || "http://localhost:5173",
  databaseUrl: process.env.DATABASE_URL || "",
  mongodbUri: process.env.MONGODB_URI || "",
  jwtSecret: process.env.JWT_SECRET || "dev-only-jwt-secret-change-in-prod",
  adminUsername: process.env.ADMIN_USERNAME || "admin",
  adminPassword: process.env.ADMIN_PASSWORD || "admin123",
  syncAgentUsername: process.env.ESSL_AGENT_USERNAME || "essl-sync-agent",
  syncAgentPassword: (process.env.ESSL_AGENT_PASSWORD || "").trim(),
  defaultProvider: (VALID_PROVIDERS.includes(
    (process.env.DEFAULT_AI_PROVIDER || "").toLowerCase() as ProviderId
  )
    ? (process.env.DEFAULT_AI_PROVIDER || "").toLowerCase()
    : "openai") as ProviderId,
  fallbackPriority: parsePriority(process.env.AI_FALLBACK_PRIORITY),
  aiTimeoutMs: Math.max(2000, Number(process.env.AI_REQUEST_TIMEOUT_MS || 12000)),
  aiMaxRetries: Math.min(3, Math.max(0, Number(process.env.AI_MAX_RETRIES || 1))),
  translationVersion: process.env.TRANSLATION_VERSION || "v1",
  openai: {
    apiKey: (process.env.OPENAI_API_KEY || "").trim(),
    model: (process.env.OPENAI_MODEL || "gpt-4o-mini").trim(),
  },
  gemini: {
    apiKey: (process.env.GEMINI_API_KEY || "").trim(),
    model: (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim(),
  },
  grok: {
    apiKey: (process.env.XAI_API_KEY || "").trim(),
    model: (process.env.XAI_MODEL || "grok-2-latest").trim(),
  },
};

if (env.nodeEnv === "production") {
  if (
    !process.env.JWT_SECRET ||
    env.jwtSecret === "dev-only-jwt-secret-change-in-prod" ||
    env.jwtSecret.length < 16
  ) {
    throw new Error(
      "FATAL: Production requires a strong JWT_SECRET (at least 16 characters, not the dev default)."
    );
  }
  if (!process.env.ADMIN_PASSWORD || env.adminPassword === "admin123") {
    throw new Error(
      "FATAL: Production requires a strong ADMIN_PASSWORD (must not be the dev default)."
    );
  }
}

export function isKeyConfigured(key: string): boolean {
  if (!key) return false;
  if (key.includes("your_") && key.includes("_here")) return false;
  return key.length >= 8;
}

/**
 * Returns only whether a key is configured + safe 4-char suffix for diagnostics.
 * Never returns the complete API key or prefix secrets to any client.
 */
export function getKeyPresenceSummary(key: string): {
  configured: boolean;
  keyHint: string;
} {
  if (!isKeyConfigured(key)) {
    return { configured: false, keyHint: "Not configured" };
  }
  const tail = key.slice(-4);
  return { configured: true, keyHint: `****${tail}` };
}
