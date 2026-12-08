import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "../config/database.js";
import { env, type ProviderId } from "../config/env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.resolve(__dirname, "../../.cache");
const CONFIG_FILE = path.join(CACHE_DIR, "provider-config.json");

export interface PersistedProviderConfig {
  providerId: ProviderId;
  enabled: boolean;
  priorityOrder: number;
  model: string;
  updatedAt: string;
}

class ProviderConfigRepository {
  private memory = new Map<ProviderId, PersistedProviderConfig>();

  private getDefaults(): PersistedProviderConfig[] {
    const now = new Date().toISOString();
    const modelMap: Record<ProviderId, string> = {
      openai: env.openai.model,
      gemini: env.gemini.model,
      grok: env.grok.model,
    };
    return env.fallbackPriority.map((providerId, idx) => ({
      providerId,
      enabled: true,
      priorityOrder: idx + 1,
      model: modelMap[providerId],
      updatedAt: now,
    }));
  }

  private loadFromFile(): PersistedProviderConfig[] {
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const raw = fs.readFileSync(CONFIG_FILE, "utf-8");
        const parsed = JSON.parse(raw) as PersistedProviderConfig[];
        if (Array.isArray(parsed) && parsed.length === 3) {
          return parsed;
        }
      }
    } catch {
      // fallback to defaults
    }
    return this.getDefaults();
  }

  private saveToFile(items: PersistedProviderConfig[]): void {
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(items, null, 2), "utf-8");
    } catch {
      // ignore
    }
  }

  async getAll(): Promise<PersistedProviderConfig[]> {
    const pool = db.getPool();
    if (pool) {
      const res = await pool.query<{
        provider_id: ProviderId;
        enabled: boolean;
        priority_order: number;
        model: string;
        updated_at: Date;
      }>(`SELECT * FROM ai_provider_configs ORDER BY priority_order ASC`);

      if (res.rows.length > 0) {
        return res.rows.map((r) => ({
          providerId: r.provider_id,
          enabled: r.enabled,
          priorityOrder: r.priority_order,
          model: r.model,
          updatedAt: r.updated_at.toISOString(),
        }));
      }

      const defaults = this.getDefaults();
      for (const item of defaults) {
        await this.upsert(item);
      }
      return defaults;
    }

    if (this.memory.size === 0) {
      const loaded = this.loadFromFile();
      for (const item of loaded) {
        this.memory.set(item.providerId, item);
      }
    }
    return Array.from(this.memory.values()).sort(
      (a, b) => a.priorityOrder - b.priorityOrder
    );
  }

  async upsert(config: PersistedProviderConfig): Promise<void> {
    const pool = db.getPool();
    if (pool) {
      await pool.query(
        `INSERT INTO ai_provider_configs (provider_id, enabled, priority_order, model, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (provider_id) DO UPDATE SET
           enabled = EXCLUDED.enabled,
           priority_order = EXCLUDED.priority_order,
           model = EXCLUDED.model,
           updated_at = NOW()`,
        [
          config.providerId,
          config.enabled,
          config.priorityOrder,
          config.model,
        ]
      );
      return;
    }

    this.memory.set(config.providerId, {
      ...config,
      updatedAt: new Date().toISOString(),
    });
    this.saveToFile(
      Array.from(this.memory.values()).sort(
        (a, b) => a.priorityOrder - b.priorityOrder
      )
    );
  }

  async logUsage(entry: {
    providerId: string;
    operation: string;
    context: string;
    sourceLang?: string;
    targetLang?: string;
    cacheHit: boolean;
    success: boolean;
    latencyMs: number;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    errorMessage?: string;
  }): Promise<void> {
    const pool = db.getPool();
    if (!pool) return;
    try {
      await pool.query(
        `INSERT INTO ai_usage_logs (
          provider_id, operation, context, source_lang, target_lang,
          cache_hit, success, latency_ms, prompt_tokens, completion_tokens,
          total_tokens, error_message
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          entry.providerId,
          entry.operation,
          entry.context,
          entry.sourceLang || null,
          entry.targetLang || null,
          entry.cacheHit,
          entry.success,
          entry.latencyMs,
          entry.promptTokens || 0,
          entry.completionTokens || 0,
          entry.totalTokens || 0,
          entry.errorMessage || null,
        ]
      );
    } catch {
      // non-fatal telemetry write
    }
  }
}

export const providerConfigRepo = new ProviderConfigRepository();
