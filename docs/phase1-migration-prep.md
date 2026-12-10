# VS GARMENTS HRMS — Phase 1: Data Protection & Migration Preparation

> **Status:** Preparation Only (No migrations executed, no existing files/DBs modified).

---

## A. Data Backup Plan & Utility

### 1. Browser `localStorage` Export Utility
- **File:** `src/utils/localStorageBackup.ts`
- **Functions:** `createLocalStorageBackup()` and `downloadLocalStorageBackup()`
- **Behavior:** Strictly read-only. Scans all known `STORAGE_KEYS` (`18` keys), auxiliary `vsg_hrms_*` flags/cache keys (`5` keys), plus any dynamic `vsg_hrms_*` keys present in `localStorage`, and exports a timestamped JSON file (`vs-garments-localstorage-backup-<timestamp>.json`) with `recordCounts`.

#### Complete `localStorage` Keys Identified (`23` data/config keys + `1` redacted auth token)
1. `vsg_hrms_language`
2. `vsg_hrms_theme`
3. `vsg_hrms_employees_v1`
4. `vsg_hrms_attendance_v1`
5. `vsg_hrms_holidays_v1`
6. `vsg_hrms_devices_v2`
7. `vsg_hrms_router_ip_v1`
8. `vsg_hrms_punch_logs_v2`
9. `vsg_hrms_payroll_runs_v1`
10. `vsg_hrms_leaves_v1`
11. `vsg_hrms_settings_v1`
12. `vsg_hrms_gst_invoices_v1`
13. `vsg_hrms_gst_parties_v1`
14. `vsg_hrms_gst_items_v1`
15. `vsg_hrms_weekly_salary_reports_v1`
16. `vsg_hrms_current_week_start_v1`
17. `vsg_hrms_biometric_autosync_v1`
18. `vsg_hrms_attendance_seeded_date`
19. `vsg_hrms_shift_wage_v1`
20. `vsg_hrms_punch_logs_inout_v1`
21. `vsg_hrms_active65_migrated_v1`
22. `vsg_hrms_ai_cache_v1`
23. `vsg_hrms_backend_user`
24. `vsg_hrms_backend_jwt` *(automatically exported as `"[REDACTED]"` so secrets are never leaked)*

### 2. MongoDB Offline-Safe Backup Plan
Because MongoDB at `127.0.0.1:27017` is currently offline (`ECONNREFUSED`), run the following **read-only** commands on the machine where MongoDB is active **before** any migration:

```bash
# 1. Full binary BSON backup (zero writes)
mongodump --uri="<MONGODB_URI>" --out="./backups/mongo-$(date +%Y%m%d-%H%M%S)"

# 2. Human-readable JSON exports per collection
mongoexport --uri="<MONGODB_URI>" --collection=biometric_punch_logs --out="./backups/biometric_punch_logs.json" --jsonArray
mongoexport --uri="<MONGODB_URI>" --collection=attendance_records --out="./backups/attendance_records.json" --jsonArray
mongoexport --uri="<MONGODB_URI>" --collection=weekly_salary_reports --out="./backups/weekly_salary_reports.json" --jsonArray
```

Also back up `backend/.cache/*.json` if that directory exists on any teammate's machine.

---

## B. PostgreSQL Schema Proposal (Additive Only — Zero Conflicts)

### Existing Tables in `backend/src/db/schema.sql` (Preserved As-Is)
1. `ai_translation_cache` (PK `id`, UNIQUE `cache_key`)
2. `ai_provider_configs` (PK `provider_id`)
3. `ai_usage_logs` (PK `id`)
4. `biometric_punch_logs` (PK `id`, UNIQUE `(device_id, employee_id, punch_time)`)
5. `attendance_wages` (PK `id`, UNIQUE `(employee_id, work_date)`)
6. `weekly_salary_reports` (PK `id`, UNIQUE `week_start`)

> **Important:** Do **not** recreate `biometric_punch_logs`, `attendance_wages`, or `weekly_salary_reports`. Only add missing columns (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`) if needed (e.g., `shift_breakdown`, `notes`, `is_late`, `late_minutes`, `overtime_hours` on `attendance_wages`; `device_name` on `biometric_punch_logs`).

### Proposed New Tables (DDL Draft — Not Executed)

```sql
-- 1. Employees
CREATE TABLE IF NOT EXISTS employees (
  id VARCHAR(30) PRIMARY KEY, -- e.g. 'VSG001'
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

-- 2. Biometric Devices
CREATE TABLE IF NOT EXISTS biometric_devices (
  id VARCHAR(30) PRIMARY KEY, -- e.g. 'DEV-1'
  device_id VARCHAR(50) NOT NULL UNIQUE, -- e.g. 'ESSL-VSG-01'
  name VARCHAR(120) NOT NULL,
  model VARCHAR(80) NOT NULL,
  ip_address VARCHAR(45) NOT NULL,
  location VARCHAR(120) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Connected' CHECK (status IN ('Connected', 'Disconnected', 'Syncing', 'Error')),
  last_sync TIMESTAMPTZ,
  total_punch_records INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Leave Requests
CREATE TABLE IF NOT EXISTS leave_requests (
  id VARCHAR(40) PRIMARY KEY, -- e.g. 'LEV-2026-001'
  employee_id VARCHAR(30) NOT NULL REFERENCES employees(id) ON UPDATE CASCADE ON DELETE RESTRICT,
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

-- 4. Holidays
CREATE TABLE IF NOT EXISTS holidays (
  id VARCHAR(30) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  name_ta VARCHAR(120) NOT NULL,
  holiday_date DATE NOT NULL UNIQUE,
  type VARCHAR(20) NOT NULL CHECK (type IN ('Public', 'Company'))
);

-- 5. Monthly Payroll Runs
CREATE TABLE IF NOT EXISTS payroll_runs (
  id VARCHAR(30) PRIMARY KEY, -- e.g. 'RUN-2026-12'
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INTEGER NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Approved')),
  approved_at TIMESTAMPTZ,
  approved_by VARCHAR(80),
  total_employees INTEGER NOT NULL DEFAULT 0,
  total_net_salary INTEGER NOT NULL DEFAULT 0,
  UNIQUE (month, year)
);

-- 6. Monthly Payroll Records
CREATE TABLE IF NOT EXISTS payroll_records (
  id VARCHAR(50) PRIMARY KEY, -- e.g. 'PAY-2026-12-VSG001'
  run_id VARCHAR(30) NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
  employee_id VARCHAR(30) NOT NULL REFERENCES employees(id) ON UPDATE CASCADE ON DELETE RESTRICT,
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

-- 7. Customer Billing & Payments (GST / Cash Invoices)
CREATE TABLE IF NOT EXISTS invoice_parties (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  gstin VARCHAR(20) NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  phone VARCHAR(30) NOT NULL DEFAULT '',
  state VARCHAR(60) NOT NULL DEFAULT 'Tamil Nadu',
  UNIQUE (name, gstin)
);

CREATE TABLE IF NOT EXISTS invoice_catalog_items (
  id VARCHAR(40) PRIMARY KEY,
  description VARCHAR(200) NOT NULL,
  hsn_code VARCHAR(20) NOT NULL DEFAULT '',
  uom VARCHAR(20) NOT NULL DEFAULT 'PCS',
  default_rate NUMERIC(12, 2) NOT NULL DEFAULT 0,
  group_name VARCHAR(80) NOT NULL DEFAULT 'GENERAL'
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

-- 8. Company Settings (Singleton config JSONB)
CREATE TABLE IF NOT EXISTS company_settings (
  id VARCHAR(30) PRIMARY KEY DEFAULT 'default',
  settings_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## C. Migration Mapping (Source → PostgreSQL)

| Domain | Source (`localStorage` / MongoDB / Seed) | Destination Table | Key Field Mapping |
|---|---|---|---|
| **Employees** | `vsg_hrms_employees_v1` / `src/data/employees.ts` | `employees` | `id→id`, `rNo→r_no`, `fullName→full_name`, `fullNameTa→full_name_ta`, `joiningDate→joining_date`, `biometricId→biometric_id`, `monthlySalary→monthly_salary`, `leaveBalance.{casual,sick,earned}→{casual,sick,earned}_leave_balance` |
| **Attendance & Wages** | `vsg_hrms_attendance_v1` / Mongo `attendance_records` | `attendance_wages` *(existing)* | `employeeId→employee_id`, `date→work_date`, `checkIn→check_in`, `checkOut→check_out`, `workingHours→working_hours`, `shift1Completed→shift1_completed`, `shift2Completed→shift2_completed`, `dailyWage→daily_wage`, `missingPunch→missing_punch`, `verificationStatus→verification_status`, `approvedWage→approved_wage` |
| **Biometric Punches** | `vsg_hrms_punch_logs_v2` / Mongo `biometric_punch_logs` | `biometric_punch_logs` *(existing)* | `deviceId→device_id`, `employeeId→employee_id`, `biometricId→biometric_id`, `punchTime→punch_time`, `punchType→punch_type`, `verifyMode→verify_mode` |
| **Biometric Devices** | `vsg_hrms_devices_v2` / `src/data/devices.ts` | `biometric_devices` | `id→id`, `deviceId→device_id`, `ipAddress→ip_address`, `lastSync→last_sync`, `totalPunchRecords→total_punch_records` |
| **Leave Requests** | `vsg_hrms_leaves_v1` / `src/data/leaves.ts` | `leave_requests` | `id→id`, `employeeId→employee_id`, `leaveType→leave_type`, `fromDate→from_date`, `toDate→to_date`, `appliedAt→applied_at`, `reviewedAt→reviewed_at`, `reviewNote→review_note` |
| **Holidays** | `vsg_hrms_holidays_v1` / `src/data/attendance.ts` | `holidays` | `id→id`, `name→name`, `nameTa→name_ta`, `date→holiday_date`, `type→type` |
| **Weekly Wages** | `vsg_hrms_weekly_salary_reports_v1` / Mongo `weekly_salary_reports` | `weekly_salary_reports` *(existing)* | `weekStart→week_start`, `weekEnd→week_end`, `totalPayable→total_payable`, `totalDayShifts→total_day_shifts`, `totalFullDays→total_full_days`, `pendingVerifications→pending_verifications`, `missingPunches→missing_punches`, `employees→report_json` |
| **Monthly Payroll** | `vsg_hrms_payroll_runs_v1` | `payroll_runs` + `payroll_records` | Run header → `payroll_runs`; `run.records[]` → `payroll_records` linked via `run_id` |
| **Customer Billing & Payments** | `vsg_hrms_gst_parties_v1`, `vsg_hrms_gst_items_v1`, `vsg_hrms_gst_invoices_v1` | `invoice_parties`, `invoice_catalog_items`, `gst_invoices`, `gst_invoice_items`, `gst_invoice_taxes`, `customer_payments` | Invoice header → `gst_invoices`; `items[]` → `gst_invoice_items`; `taxes[]` → `gst_invoice_taxes`; paid invoices (`status='Paid'`) can seed initial `customer_payments` rows |
| **Company Settings** | `vsg_hrms_settings_v1` / `src/data/settings.ts` | `company_settings` | Full `AppSettings` object → `settings_json` (`id='default'`) |

---

## D. Unresolved Data Sources

1. **MongoDB (`127.0.0.1:27017`)**: Inaccessible (`ECONNREFUSED`). Cannot verify if your friends have live `biometric_punch_logs`, `attendance_records`, or `weekly_salary_reports` stored in a stopped local MongoDB instance or on another machine.
2. **Teammates' Browser `localStorage`**: Stored locally inside each teammate's browser. Must be exported via `downloadLocalStorageBackup()` before switching frontend reads to the backend API.
3. **`backend/.cache/`**: Not present on this machine; check teammates' machines for `biometric-store.json`, `provider-config.json`, and `translation-cache.json`.

---

## E. Phase 1 → Phase 2 Verification Checklist

- [ ] Run `downloadLocalStorageBackup()` on every active browser session with live data and archive the JSON files.
- [ ] Run `mongodump` / `mongoexport` on any machine where MongoDB has data.
- [ ] Confirm `backend/.cache/*.json` is backed up if present on any teammate's machine.
- [ ] Review and approve the proposed PostgreSQL DDL (`docs/phase1-migration-prep.md`) before Phase 2 execution.
- [ ] Confirm whether `attendance_wages` should be extended with `shift_breakdown`, `is_late`, `late_minutes`, `overtime_hours`, and `notes` columns.
