-- Safe additive migration: employee-specific Full/Half Shift salary rules
-- Strictly scoped to VSG155 (navanithan), VSG156 (sudhir), VSG159 (abthesh), VSG162 (raju).
-- Restores VSG162 (deleted 2026-12-25T05:21:37Z) and re-links biometric_device_users id=1238 without fabricating personal details.
-- Does NOT modify attendance_wages, biometric_punch_logs, or any other employee.

BEGIN;

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS full_shift_salary NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS half_shift_salary NUMERIC(10, 2);

INSERT INTO employees (
  id, r_no, full_name, phone, address, department, designation,
  joining_date, biometric_id, monthly_salary, status, attendance_only
) VALUES (
  'VSG162', 162, 'raju', '', '', 'Pending Setup', 'Pending Setup',
  '2026-12-24'::date, '162', 0, 'Active', FALSE
)
ON CONFLICT (id) DO NOTHING;

UPDATE biometric_device_users
SET matched_employee_id = 'VSG162',
    mapping_status = 'Mapped',
    updated_at = NOW()
WHERE id = 1238
  AND biometric_pin = '162'
  AND (matched_employee_id IS NULL OR matched_employee_id = 'VSG162');

UPDATE employees
SET full_shift_salary = 1050,
    half_shift_salary = 350,
    salary_effective_date = '2026-12-25'::date,
    salary_updated_by = 'migration:20261225',
    salary_updated_at = NOW(),
    updated_at = NOW()
WHERE id IN ('VSG155', 'VSG156', 'VSG162')
  AND attendance_only = FALSE;

UPDATE employees
SET full_shift_salary = 950,
    half_shift_salary = 310,
    salary_effective_date = '2026-12-25'::date,
    salary_updated_by = 'migration:20261225',
    salary_updated_at = NOW(),
    updated_at = NOW()
WHERE id = 'VSG159'
  AND attendance_only = FALSE;

COMMIT;
