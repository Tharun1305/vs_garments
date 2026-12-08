-- VS GARMENTS HRMS - PostgreSQL Schema for AI Language System

CREATE TABLE IF NOT EXISTS ai_translation_cache (
  id SERIAL PRIMARY KEY,
  cache_key VARCHAR(64) NOT NULL UNIQUE,
  source_lang VARCHAR(10) NOT NULL,
  target_lang VARCHAR(10) NOT NULL,
  original_text TEXT NOT NULL,
  translated_text TEXT NOT NULL,
  context VARCHAR(50) NOT NULL DEFAULT 'general',
  translation_version VARCHAR(20) NOT NULL DEFAULT 'v1',
  provider_used VARCHAR(30) NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_cache_lookup
  ON ai_translation_cache (cache_key);

CREATE TABLE IF NOT EXISTS ai_provider_configs (
  provider_id VARCHAR(20) PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  priority_order INTEGER NOT NULL,
  model VARCHAR(80) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id SERIAL PRIMARY KEY,
  provider_id VARCHAR(20) NOT NULL,
  operation VARCHAR(30) NOT NULL,
  context VARCHAR(50) NOT NULL DEFAULT 'general',
  source_lang VARCHAR(10),
  target_lang VARCHAR(10),
  cache_hit BOOLEAN NOT NULL DEFAULT FALSE,
  success BOOLEAN NOT NULL DEFAULT TRUE,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
