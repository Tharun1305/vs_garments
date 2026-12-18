-- Safe additive migration: preserve automatic calculated wage and manual correction audit metadata
BEGIN;

ALTER TABLE attendance_wages
  ADD COLUMN IF NOT EXISTS auto_calculated_wage NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS correction_reason TEXT,
  ADD COLUMN IF NOT EXISTS corrected_by VARCHAR(80),
  ADD COLUMN IF NOT EXISTS corrected_at TIMESTAMPTZ;

COMMIT;
