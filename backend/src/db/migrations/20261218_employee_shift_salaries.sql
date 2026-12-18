-- Safe additive migration: employee-wise shift salary settings and assignment
BEGIN;

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS shift1_salary NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS shift2_salary NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS shift_assignment VARCHAR(20)
    CHECK (shift_assignment IN ('SHIFT_1', 'SHIFT_2', 'BOTH')),
  ADD COLUMN IF NOT EXISTS salary_effective_date DATE,
  ADD COLUMN IF NOT EXISTS salary_updated_by VARCHAR(80),
  ADD COLUMN IF NOT EXISTS salary_updated_at TIMESTAMPTZ;

ALTER TABLE attendance_wages
  ADD COLUMN IF NOT EXISTS assigned_shift VARCHAR(20);

COMMIT;
