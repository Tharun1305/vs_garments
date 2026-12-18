-- Safe additive migration: mark attendance-only employees (e.g. Sumithra, VSG100 / biometric_id 100)
BEGIN;

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS attendance_only BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE employees
SET attendance_only = TRUE,
    shift_assignment = NULL,
    shift1_salary = NULL,
    shift2_salary = NULL,
    updated_at = NOW()
WHERE id = 'VSG100'
  AND biometric_id = '100';

COMMIT;
