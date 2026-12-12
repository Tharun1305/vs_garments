-- VS GARMENTS HRMS - PostgreSQL Schema (Safe Additive Migrations)
-- Preserves all existing tables; uses IF NOT EXISTS and ADD COLUMN IF NOT EXISTS.

-- ============================================================
-- 1. EXISTING AI & TRANSLATION TABLES (Preserved)
-- ============================================================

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

-- ============================================================
-- 2. EXISTING BIOMETRIC & WAGE TABLES (Preserved + Safely Extended)
-- ============================================================

CREATE TABLE IF NOT EXISTS biometric_punch_logs (
  id SERIAL PRIMARY KEY,
  device_id VARCHAR(50) NOT NULL,
  employee_id VARCHAR(30) NOT NULL,
  biometric_id VARCHAR(30) NOT NULL,
  punch_time TIMESTAMPTZ NOT NULL,
  punch_type VARCHAR(10) NOT NULL CHECK (punch_type IN ('IN', 'OUT', 'UNKNOWN')),
  verify_mode VARCHAR(20) NOT NULL DEFAULT 'Fingerprint',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (device_id, employee_id, punch_time)
);

ALTER TABLE biometric_punch_logs
  ADD COLUMN IF NOT EXISTS device_name VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS employee_name VARCHAR(120) NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_punch_logs_emp_time
  ON biometric_punch_logs (employee_id, punch_time DESC);

CREATE TABLE IF NOT EXISTS biometric_device_users (
  id SERIAL PRIMARY KEY,
  device_id VARCHAR(50) NOT NULL,
  device_uid INTEGER NOT NULL,
  biometric_pin VARCHAR(30) NOT NULL,
  device_name VARCHAR(120) NOT NULL DEFAULT '',
  privilege INTEGER NOT NULL DEFAULT 0,
  has_password BOOLEAN NOT NULL DEFAULT FALSE,
  card_number VARCHAR(40) NOT NULL DEFAULT '',
  admin_display_name VARCHAR(120),
  fingerprint_count INTEGER,
  face_enrolled BOOLEAN,
  matched_employee_id VARCHAR(30) REFERENCES employees(id) ON UPDATE CASCADE ON DELETE SET NULL,
  mapping_status VARCHAR(20) NOT NULL DEFAULT 'Unmapped' CHECK (mapping_status IN ('Mapped', 'Unmapped')),
  device_status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (device_status IN ('Active', 'Inactive')),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (device_id, biometric_pin)
);

CREATE INDEX IF NOT EXISTS idx_device_users_mapping
  ON biometric_device_users (mapping_status, device_status);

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

ALTER TABLE attendance_wages
  ADD COLUMN IF NOT EXISTS overtime_hours NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_late BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS late_minutes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shift_breakdown VARCHAR(40) NOT NULL DEFAULT 'None';

CREATE INDEX IF NOT EXISTS idx_attendance_wages_date
  ON attendance_wages (work_date);

CREATE INDEX IF NOT EXISTS idx_attendance_wages_emp_date
  ON attendance_wages (employee_id, work_date DESC);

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

-- ============================================================
-- 3. CORE HRMS TABLES (Employees, Devices, Leaves, Holidays, Payroll)
-- ============================================================

CREATE TABLE IF NOT EXISTS employees (
  id VARCHAR(30) PRIMARY KEY,
  r_no INTEGER UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  full_name_ta VARCHAR(120),
  photo TEXT,
  phone VARCHAR(25) NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  department VARCHAR(80) NOT NULL DEFAULT 'Stitching',
  designation VARCHAR(80) NOT NULL DEFAULT 'Tailor / Sewing Operator',
  joining_date DATE NOT NULL,
  biometric_id VARCHAR(30) NOT NULL UNIQUE,
  monthly_salary INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  shift VARCHAR(80),
  casual_leave_balance INTEGER NOT NULL DEFAULT 8,
  sick_leave_balance INTEGER NOT NULL DEFAULT 6,
  earned_leave_balance INTEGER NOT NULL DEFAULT 10,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_status ON employees (status);
CREATE INDEX IF NOT EXISTS idx_employees_dept ON employees (department);

CREATE TABLE IF NOT EXISTS biometric_devices (
  id VARCHAR(30) PRIMARY KEY,
  device_id VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  model VARCHAR(80) NOT NULL,
  ip_address VARCHAR(45) NOT NULL,
  location VARCHAR(120) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Connected' CHECK (status IN ('Connected', 'Disconnected', 'Syncing', 'Error')),
  last_sync TIMESTAMPTZ,
  total_punch_records INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id VARCHAR(40) PRIMARY KEY,
  employee_id VARCHAR(30) NOT NULL REFERENCES employees(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  employee_name VARCHAR(120) NOT NULL DEFAULT '',
  department VARCHAR(80) NOT NULL DEFAULT '',
  leave_type VARCHAR(30) NOT NULL,
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  days INTEGER NOT NULL CHECK (days >= 1),
  reason TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  applied_at DATE NOT NULL,
  reviewed_at DATE,
  review_note TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON leave_requests (status);
CREATE INDEX IF NOT EXISTS idx_leave_requests_emp ON leave_requests (employee_id);

CREATE TABLE IF NOT EXISTS holidays (
  id VARCHAR(30) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  name_ta VARCHAR(120) NOT NULL,
  holiday_date DATE NOT NULL UNIQUE,
  type VARCHAR(20) NOT NULL CHECK (type IN ('Public', 'Company'))
);

CREATE TABLE IF NOT EXISTS payroll_runs (
  id VARCHAR(30) PRIMARY KEY,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INTEGER NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status VARCHAR(20) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Approved')),
  approved_at TIMESTAMPTZ,
  approved_by VARCHAR(80),
  total_employees INTEGER NOT NULL DEFAULT 0,
  total_net_salary INTEGER NOT NULL DEFAULT 0,
  UNIQUE (month, year)
);

CREATE TABLE IF NOT EXISTS payroll_records (
  id VARCHAR(50) PRIMARY KEY,
  run_id VARCHAR(30) NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
  employee_id VARCHAR(30) NOT NULL REFERENCES employees(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  employee_name VARCHAR(120) NOT NULL DEFAULT '',
  department VARCHAR(80) NOT NULL DEFAULT '',
  designation VARCHAR(80) NOT NULL DEFAULT '',
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
  monthly_salary INTEGER NOT NULL,
  basic_salary INTEGER NOT NULL,
  working_days INTEGER NOT NULL,
  present_days NUMERIC(5, 2) NOT NULL,
  half_days INTEGER NOT NULL DEFAULT 0,
  paid_leave_days INTEGER NOT NULL DEFAULT 0,
  unpaid_leave_days INTEGER NOT NULL DEFAULT 0,
  absent_days INTEGER NOT NULL DEFAULT 0,
  overtime_hours NUMERIC(6, 2) NOT NULL DEFAULT 0,
  overtime_amount INTEGER NOT NULL DEFAULT 0,
  bonus INTEGER NOT NULL DEFAULT 0,
  advance_salary INTEGER NOT NULL DEFAULT 0,
  deductions INTEGER NOT NULL DEFAULT 0,
  absent_deduction INTEGER NOT NULL DEFAULT 0,
  gross_earned INTEGER NOT NULL DEFAULT 0,
  net_salary INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Approved')),
  approved_at TIMESTAMPTZ,
  UNIQUE (month, year, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_payroll_records_run ON payroll_records (run_id);

-- ============================================================
-- 4. CUSTOMERS, BILLING (GST/CASH INVOICES) & PAYMENTS
-- ============================================================

CREATE TABLE IF NOT EXISTS invoice_parties (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  gstin VARCHAR(20) NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  phone VARCHAR(30) NOT NULL DEFAULT '',
  state VARCHAR(60) NOT NULL DEFAULT 'Tamil Nadu',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (name, gstin)
);

CREATE TABLE IF NOT EXISTS invoice_catalog_items (
  id VARCHAR(40) PRIMARY KEY,
  description VARCHAR(200) NOT NULL,
  hsn_code VARCHAR(20) NOT NULL DEFAULT '',
  uom VARCHAR(20) NOT NULL DEFAULT 'PCS',
  default_rate NUMERIC(12, 2) NOT NULL DEFAULT 0,
  group_name VARCHAR(80) NOT NULL DEFAULT 'GENERAL',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gst_invoices (
  id VARCHAR(40) PRIMARY KEY,
  invoice_kind VARCHAR(10) NOT NULL CHECK (invoice_kind IN ('GST', 'CASH')),
  invoice_no VARCHAR(40) NOT NULL UNIQUE,
  invoice_date DATE NOT NULL,
  invoice_time VARCHAR(20) NOT NULL DEFAULT '',
  party_id VARCHAR(40) REFERENCES invoice_parties(id) ON DELETE SET NULL,
  party_name VARCHAR(160) NOT NULL,
  delivery_to_id VARCHAR(40) REFERENCES invoice_parties(id) ON DELETE SET NULL,
  delivery_to_name VARCHAR(160) NOT NULL DEFAULT '',
  order_no VARCHAR(60) NOT NULL DEFAULT '',
  no_of_carton VARCHAR(40) NOT NULL DEFAULT '',
  header_hsn_code VARCHAR(20) NOT NULL DEFAULT '',
  vehicle_no VARCHAR(40) NOT NULL DEFAULT '',
  eway_no VARCHAR(40) NOT NULL DEFAULT '',
  transport_name VARCHAR(120) NOT NULL DEFAULT '',
  group_name VARCHAR(80) NOT NULL DEFAULT 'GENERAL',
  total_qty NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_rolls VARCHAR(40) NOT NULL DEFAULT '',
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  gst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  other_charges_sign CHAR(1) NOT NULL DEFAULT '+' CHECK (other_charges_sign IN ('+', '-')),
  other_charges NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tcs_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  tcs_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  round_off NUMERIC(8, 2) NOT NULL DEFAULT 0,
  net_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Paid', 'Partial', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gst_invoices_date ON gst_invoices (invoice_date DESC);
CREATE INDEX IF NOT EXISTS idx_gst_invoices_status ON gst_invoices (status);

CREATE TABLE IF NOT EXISTS gst_invoice_items (
  id VARCHAR(50) PRIMARY KEY,
  invoice_id VARCHAR(40) NOT NULL REFERENCES gst_invoices(id) ON DELETE CASCADE,
  description VARCHAR(200) NOT NULL,
  hsn_code VARCHAR(20) NOT NULL DEFAULT '',
  qty NUMERIC(12, 2) NOT NULL DEFAULT 0,
  uom VARCHAR(20) NOT NULL DEFAULT 'PCS',
  rate NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS gst_invoice_taxes (
  id VARCHAR(50) PRIMARY KEY,
  invoice_id VARCHAR(40) NOT NULL REFERENCES gst_invoices(id) ON DELETE CASCADE,
  tax_name VARCHAR(40) NOT NULL,
  tax_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  value NUMERIC(12, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS customer_payments (
  id VARCHAR(50) PRIMARY KEY,
  invoice_id VARCHAR(40) NOT NULL REFERENCES gst_invoices(id) ON DELETE CASCADE,
  payment_date DATE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  payment_mode VARCHAR(30) NOT NULL DEFAULT 'Bank Transfer',
  reference_no VARCHAR(80),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_payments_invoice ON customer_payments (invoice_id);

-- ============================================================
-- 5. COMPANY SETTINGS & AUDIT LOGS
-- ============================================================

CREATE TABLE IF NOT EXISTS company_settings (
  id VARCHAR(30) PRIMARY KEY DEFAULT 'default',
  settings_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor VARCHAR(80) NOT NULL DEFAULT 'admin',
  action VARCHAR(60) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(60) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);
