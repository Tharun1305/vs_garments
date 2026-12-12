-- Safe migration: allow UNKNOWN punch_type in biometric_punch_logs
-- DO NOT run automatically without review & approval.
BEGIN;

ALTER TABLE biometric_punch_logs
  DROP CONSTRAINT IF EXISTS biometric_punch_logs_punch_type_check;

ALTER TABLE biometric_punch_logs
  ADD CONSTRAINT biometric_punch_logs_punch_type_check
  CHECK (punch_type IN ('IN', 'OUT', 'UNKNOWN'));

COMMIT;
