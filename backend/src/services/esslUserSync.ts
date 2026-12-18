import { db } from "../config/database.js";
import type { EsslDeviceUser } from "./esslTcpClient.js";

export interface EmployeeMatchTarget {
  id: string;
  rNo: number | null;
  biometricId: string | null;
}

/**
 * Matches a biometric device PIN strictly against explicit employees.biometric_id
 * or verified employees.r_no. Never infers a match from employees.id.
 */
export function matchEmployeeByPin(
  pin: string,
  employees: EmployeeMatchTarget[]
): string | null {
  const clean = pin.trim();
  if (!clean) return null;

  const upperPin = clean.toUpperCase();
  const numericPin = /^\d+$/.test(clean) ? Number(clean) : null;
  const bioCandidate =
    numericPin !== null ? `BIO-${1000 + numericPin}` : null;

  for (const emp of employees) {
    if (emp.biometricId) {
      const bioUpper = emp.biometricId.trim().toUpperCase();
      if (bioUpper === upperPin || (bioCandidate && bioUpper === bioCandidate)) {
        return emp.id;
      }
    }
    if (numericPin !== null && emp.rNo !== null && emp.rNo === numericPin) {
      return emp.id;
    }
  }
  return null;
}

export interface SyncUsersInput {
  deviceId: string;
  isCompleteSnapshot: boolean;
  users: EsslDeviceUser[];
}

export interface SyncUsersResult {
  received: number;
  inserted: number;
  updated: number;
  inactivated: number;
  mappedCount: number;
  unmappedCount: number;
  committed: boolean;
  storageBackend: "postgresql";
}

export async function syncDeviceUsersToPostgres(
  input: SyncUsersInput
): Promise<SyncUsersResult> {
  const pool = db.getPool();
  if (!pool) {
    throw new Error("POSTGRES_UNAVAILABLE");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const empRes = await client.query<{
      id: string;
      r_no: number | null;
      biometric_id: string | null;
    }>(`SELECT id, r_no, biometric_id FROM employees`);

    const employees: EmployeeMatchTarget[] = empRes.rows.map((r) => ({
      id: r.id,
      rNo: r.r_no,
      biometricId: r.biometric_id,
    }));

    // Deduplicate incoming users by biometric_pin (last wins if duplicate in payload)
    const uniqueByPin = new Map<string, EsslDeviceUser>();
    for (const u of input.users) {
      const pin = u.userId.trim();
      if (!pin) continue;
      uniqueByPin.set(pin, { ...u, userId: pin });
    }
    const dedupedUsers = Array.from(uniqueByPin.values());

    let inserted = 0;
    let updated = 0;
    let mappedCount = 0;
    let unmappedCount = 0;

    for (const u of dedupedUsers) {
      const matchedEmpId = matchEmployeeByPin(u.userId, employees);
      const autoStatus = matchedEmpId ? "Mapped" : "Unmapped";

      const res = await client.query<{
        inserted: boolean;
        mapping_status: string;
      }>(
        `INSERT INTO biometric_device_users (
           device_id, device_uid, biometric_pin, device_name, privilege,
           has_password, card_number, fingerprint_count, face_enrolled,
           matched_employee_id, mapping_status, device_status,
           first_seen_at, last_seen_at, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,NULL,$8,$9,'Active',NOW(),NOW(),NOW())
         ON CONFLICT (device_id, biometric_pin) DO UPDATE SET
           device_uid = EXCLUDED.device_uid,
           device_name = EXCLUDED.device_name,
           privilege = EXCLUDED.privilege,
           has_password = EXCLUDED.has_password,
           card_number = EXCLUDED.card_number,
           matched_employee_id = COALESCE(biometric_device_users.matched_employee_id, EXCLUDED.matched_employee_id),
           mapping_status = CASE
             WHEN COALESCE(biometric_device_users.matched_employee_id, EXCLUDED.matched_employee_id) IS NOT NULL
             THEN 'Mapped'
             ELSE 'Unmapped'
           END,
           device_status = 'Active',
           last_seen_at = NOW(),
           updated_at = NOW()
         RETURNING (xmax = 0) AS inserted, mapping_status`,
        [
          input.deviceId,
          u.uid,
          u.userId,
          u.name || "",
          u.role,
          Boolean(u.hasPassword),
          u.cardNumber || "",
          matchedEmpId,
          autoStatus,
        ]
      );

      const row = res.rows[0];
      if (row.inserted) inserted++;
      else updated++;
      if (row.mapping_status === "Mapped") mappedCount++;
      else unmappedCount++;
    }

    // Only deactivate missing users when we have a confirmed complete, non-empty snapshot
    // AND it does not look like a wiped/reset device (>50% sudden drop when >5 active users exist).
    let inactivated = 0;
    if (input.isCompleteSnapshot && dedupedUsers.length > 0) {
      const activePins = dedupedUsers.map((u) => u.userId);
      const activeCountRes = await client.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt FROM biometric_device_users WHERE device_id = $1 AND device_status = 'Active'`,
        [input.deviceId]
      );
      const currentActiveCount = activeCountRes.rows[0]?.cnt || 0;
      const isMassDrop =
        currentActiveCount > 5 && dedupedUsers.length < Math.ceil(currentActiveCount * 0.5);
      if (!isMassDrop) {
        const deactRes = await client.query(
          `UPDATE biometric_device_users
           SET device_status = 'Inactive', updated_at = NOW()
           WHERE device_id = $1
             AND device_status = 'Active'
             AND NOT (biometric_pin = ANY($2::text[]))`,
          [input.deviceId, activePins]
        );
        inactivated = deactRes.rowCount || 0;
      }
    }

    await client.query("COMMIT");
    return {
      received: dedupedUsers.length,
      inserted,
      updated,
      inactivated,
      mappedCount,
      unmappedCount,
      committed: true,
      storageBackend: "postgresql",
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function listDeviceUsersFromPostgres(deviceId?: string) {
  const pool = db.getPool();
  if (!pool) {
    throw new Error("POSTGRES_UNAVAILABLE");
  }
  const params: unknown[] = [];
  const where = deviceId ? `WHERE u.device_id = $1` : "";
  if (deviceId) params.push(deviceId);

  const res = await pool.query(
    `SELECT u.id,
            u.device_id AS "deviceId",
            u.device_uid AS "deviceUid",
            u.biometric_pin AS "biometricPin",
            u.device_name AS "deviceName",
            u.admin_display_name AS "adminDisplayName",
            u.device_sync_status AS "deviceSyncStatus",
            u.device_sync_error AS "deviceSyncError",
            u.device_synced_at AS "deviceSyncedAt",
            u.name_updated_by AS "nameUpdatedBy",
            u.name_updated_at AS "nameUpdatedAt",
            u.privilege,
            u.has_password AS "hasPassword",
            u.card_number AS "cardNumber",
            u.fingerprint_count AS "fingerprintCount",
            u.face_enrolled AS "faceEnrolled",
            u.matched_employee_id AS "matchedEmployeeId",
            u.mapping_status AS "mappingStatus",
            u.device_status AS "deviceStatus",
            u.first_seen_at AS "firstSeenAt",
            u.last_seen_at AS "lastSeenAt",
            e.full_name AS "employeeName",
            e.department AS "employeeDepartment",
            e.status AS "employeeStatus"
     FROM biometric_device_users u
     LEFT JOIN employees e ON e.id = u.matched_employee_id
     ${where}
     ORDER BY u.device_status ASC,
              CASE WHEN u.biometric_pin ~ '^\\d+$' THEN u.biometric_pin::int ELSE 999999 END ASC,
              u.biometric_pin ASC`,
    params
  );

  const mapped = res.rows.filter((r) => r.mappingStatus === "Mapped");
  const unmapped = res.rows.filter((r) => r.mappingStatus === "Unmapped");
  const inactive = res.rows.filter((r) => r.deviceStatus === "Inactive").length;

  return {
    users: res.rows,
    mapped,
    unmapped,
    summary: {
      total: res.rows.length,
      mapped: mapped.length,
      unmapped: unmapped.length,
      inactive,
    },
  };
}

export async function mapDeviceUserToEmployee(
  deviceUserRowId: number,
  employeeId: string
) {
  const pool = db.getPool();
  if (!pool) {
    throw new Error("POSTGRES_UNAVAILABLE");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const empCheck = await client.query(
      `SELECT id, full_name FROM employees WHERE id = $1`,
      [employeeId]
    );
    if (empCheck.rowCount === 0) {
      throw new Error("EMPLOYEE_NOT_FOUND");
    }

    const upd = await client.query<{ biometric_pin: string }>(
      `UPDATE biometric_device_users
       SET matched_employee_id = $1,
           mapping_status = 'Mapped',
           updated_at = NOW()
       WHERE id = $2
       RETURNING biometric_pin`,
      [employeeId, deviceUserRowId]
    );
    if (upd.rowCount === 0) {
      throw new Error("DEVICE_USER_NOT_FOUND");
    }

    const pin = upd.rows[0].biometric_pin;
    // Relink any previously staged UNMAPPED:<pin> punches in biometric_punch_logs
    const relink = await client.query(
      `UPDATE biometric_punch_logs
       SET employee_id = $1,
           employee_name = $2
       WHERE employee_id = $3
         AND NOT EXISTS (
           SELECT 1 FROM biometric_punch_logs b2
           WHERE b2.device_id = biometric_punch_logs.device_id
             AND b2.employee_id = $1
             AND b2.punch_time = biometric_punch_logs.punch_time
         )`,
      [employeeId, empCheck.rows[0].full_name, `UNMAPPED:${pin}`]
    );

    await client.query("COMMIT");
    return {
      ok: true,
      deviceUserId: deviceUserRowId,
      biometricPin: pin,
      matchedEmployeeId: employeeId,
      relinkedPunches: relink.rowCount || 0,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
