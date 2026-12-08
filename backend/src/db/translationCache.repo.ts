import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "../config/database.js";
import { env } from "../config/env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.resolve(__dirname, "../../.cache");
const CACHE_FILE = path.join(CACHE_DIR, "translation-cache.json");

export interface CachedTranslation {
  cacheKey: string;
  sourceLang: string;
  targetLang: string;
  originalText: string;
  translatedText: string;
  context: string;
  translationVersion: string;
  providerUsed: string;
  hitCount: number;
  createdAt: string;
  updatedAt: string;
}

function buildCacheKey(params: {
  sourceLang: string;
  targetLang: string;
  originalText: string;
  context: string;
  translationVersion: string;
}): string {
  const normalized = [
    params.sourceLang.toLowerCase(),
    params.targetLang.toLowerCase(),
    params.context.toLowerCase(),
    params.translationVersion,
    params.originalText.trim(),
  ].join("::");
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

class TranslationCacheRepository {
  private memoryCache = new Map<string, CachedTranslation>();
  private loaded = false;

  private ensureFileLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (fs.existsSync(CACHE_FILE)) {
        const raw = fs.readFileSync(CACHE_FILE, "utf-8");
        const parsed = JSON.parse(raw) as CachedTranslation[];
        for (const item of parsed) {
          this.memoryCache.set(item.cacheKey, item);
        }
      }
    } catch {
      // ignore corrupted cache file
    }
  }

  private persistFile(): void {
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      const items = Array.from(this.memoryCache.values()).slice(-2000);
      fs.writeFileSync(CACHE_FILE, JSON.stringify(items, null, 2), "utf-8");
    } catch {
      // ignore disk write issues
    }
  }

  async get(params: {
    sourceLang: string;
    targetLang: string;
    originalText: string;
    context: string;
    translationVersion?: string;
  }): Promise<CachedTranslation | null> {
    const version = params.translationVersion || env.translationVersion;
    const cacheKey = buildCacheKey({
      sourceLang: params.sourceLang,
      targetLang: params.targetLang,
      originalText: params.originalText,
      context: params.context,
      translationVersion: version,
    });

    const pool = db.getPool();
    if (pool) {
      const result = await pool.query<{
        cache_key: string;
        source_lang: string;
        target_lang: string;
        original_text: string;
        translated_text: string;
        context: string;
        translation_version: string;
        provider_used: string;
        hit_count: number;
        created_at: Date;
        updated_at: Date;
      }>(
        `UPDATE ai_translation_cache
         SET hit_count = hit_count + 1, updated_at = NOW()
         WHERE cache_key = $1
         RETURNING *`,
        [cacheKey]
      );

      if (result.rows.length > 0) {
        const row = result.rows[0];
        return {
          cacheKey: row.cache_key,
          sourceLang: row.source_lang,
          targetLang: row.target_lang,
          originalText: row.original_text,
          translatedText: row.translated_text,
          context: row.context,
          translationVersion: row.translation_version,
          providerUsed: row.provider_used,
          hitCount: row.hit_count,
          createdAt: row.created_at.toISOString(),
          updatedAt: row.updated_at.toISOString(),
        };
      }
      return null;
    }

    this.ensureFileLoaded();
    const existing = this.memoryCache.get(cacheKey);
    if (!existing) return null;
    existing.hitCount += 1;
    existing.updatedAt = new Date().toISOString();
    this.persistFile();
    return existing;
  }

  async set(params: {
    sourceLang: string;
    targetLang: string;
    originalText: string;
    translatedText: string;
    context: string;
    providerUsed: string;
    translationVersion?: string;
  }): Promise<CachedTranslation> {
    const version = params.translationVersion || env.translationVersion;
    const cacheKey = buildCacheKey({
      sourceLang: params.sourceLang,
      targetLang: params.targetLang,
      originalText: params.originalText,
      context: params.context,
      translationVersion: version,
    });

    const now = new Date().toISOString();
    const pool = db.getPool();
    if (pool) {
      const result = await pool.query<{
        cache_key: string;
        source_lang: string;
        target_lang: string;
        original_text: string;
        translated_text: string;
        context: string;
        translation_version: string;
        provider_used: string;
        hit_count: number;
        created_at: Date;
        updated_at: Date;
      }>(
        `INSERT INTO ai_translation_cache (
          cache_key, source_lang, target_lang, original_text, translated_text,
          context, translation_version, provider_used
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (cache_key) DO UPDATE SET
          translated_text = EXCLUDED.translated_text,
          provider_used = EXCLUDED.provider_used,
          updated_at = NOW()
        RETURNING *`,
        [
          cacheKey,
          params.sourceLang,
          params.targetLang,
          params.originalText.trim(),
          params.translatedText,
          params.context,
          version,
          params.providerUsed,
        ]
      );
      const row = result.rows[0];
      return {
        cacheKey: row.cache_key,
        sourceLang: row.source_lang,
        targetLang: row.target_lang,
        originalText: row.original_text,
        translatedText: row.translated_text,
        context: row.context,
        translationVersion: row.translation_version,
        providerUsed: row.provider_used,
        hitCount: row.hit_count,
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
      };
    }

    this.ensureFileLoaded();
    const entry: CachedTranslation = {
      cacheKey,
      sourceLang: params.sourceLang,
      targetLang: params.targetLang,
      originalText: params.originalText.trim(),
      translatedText: params.translatedText,
      context: params.context,
      translationVersion: version,
      providerUsed: params.providerUsed,
      hitCount: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.memoryCache.set(cacheKey, entry);
    this.persistFile();
    return entry;
  }

  async getStats(): Promise<{ totalEntries: number; totalCacheHits: number }> {
    const pool = db.getPool();
    if (pool) {
      const res = await pool.query<{ count: string; hits: string | null }>(
        `SELECT COUNT(*)::text AS count, COALESCE(SUM(hit_count - 1), 0)::text AS hits FROM ai_translation_cache`
      );
      return {
        totalEntries: Number(res.rows[0]?.count || 0),
        totalCacheHits: Math.max(0, Number(res.rows[0]?.hits || 0)),
      };
    }

    this.ensureFileLoaded();
    let hits = 0;
    for (const item of this.memoryCache.values()) {
      hits += Math.max(0, item.hitCount - 1);
    }
    return {
      totalEntries: this.memoryCache.size,
      totalCacheHits: hits,
    };
  }
}

export const translationCacheRepo = new TranslationCacheRepository();
