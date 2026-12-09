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

-- VS GARMENTS HRMS - Biometric Attendance & Shift-Based Daily Wage Records
-- Enforces UNIQUE (employee_id, work_date) to prevent duplicate daily salary calculations.

CREATE TABLE IF NOT EXISTS biometric_punch_logs (
  id SERIAL PRIMARY KEY,
  device_id VARCHAR(50) NOT NULL,
  employee_id VARCHAR(30) NOT NULL,
  biometric_id VARCHAR(30) NOT NULL,
  punch_time TIMESTAMPTZ NOT NULL,
  punch_type VARCHAR(10) NOT NULL CHECK (punch_type IN ('IN', 'OUT')),
  verify_mode VARCHAR(20) NOT NULL DEFAULT 'Fingerprint',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (device_id, employee_id, punch_time)
);

CREATE TABLE IF NOT EXISTS attendance_wages (
  id SERIAL PRIMARY KEY,
  employee_id VARCHAR(30) NOT NULL,
  work_date DATE NOT NULL,
  check_in VARCHAR(8) NOT NULL DEFAULT '',
  check_out VARCHAR(8) NOT NULL DEFAULT '',
  working_hours NUMERIC(5, 2) NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'Present',
  source VARCHAR(20) NOT NULL DEFAULT 'Biometric',
  shift1_completed BOOLEAN NOT NULL DEFAULT FALSE,
  shift2_completed BOOLEAN NOT NULL DEFAULT FALSE,
  shift1_pay INTEGER NOT NULL DEFAULT 0,
  shift2_pay INTEGER NOT NULL DEFAULT 0,
  daily_wage INTEGER NOT NULL DEFAULT 0,
  missing_punch BOOLEAN NOT NULL DEFAULT FALSE,
  pending_verification BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status VARCHAR(20) NOT NULL DEFAULT 'Verified',
  approved_wage INTEGER,
  corrected_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (employee_id, work_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_wages_date
  ON attendance_wages (work_date);

CREATE TABLE IF NOT EXISTS weekly_salary_reports (
  id SERIAL PRIMARY KEY,
  week_start DATE NOT NULL UNIQUE,
  week_end DATE NOT NULL,
  total_payable INTEGER NOT NULL DEFAULT 0,
  total_day_shifts INTEGER NOT NULL DEFAULT 0,
  total_full_days INTEGER NOT NULL DEFAULT 0,
  pending_verifications INTEGER NOT NULL DEFAULT 0,
  missing_punches INTEGER NOT NULL DEFAULT 0,
  report_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
