import { db } from "../config/database.js";
import type { EsslDeviceUser } from "./esslTcpClient.js";
import { calculateDailyWagesFromPunches } from "./wageCalculator.js";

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

    const recalculatedDays = await recalculateEmployeeAttendanceInTx(
      client,
      employeeId
    );

    await client.query("COMMIT");
    return {
      ok: true,
      deviceUserId: deviceUserRowId,
      biometricPin: pin,
      matchedEmployeeId: employeeId,
      relinkedPunches: relink.rowCount || 0,
      recalculatedDays,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function recalculateEmployeeAttendance(employeeId: string): Promise<number> {
  const pool = db.getPool();
  if (!pool) throw new Error("POSTGRES_UNAVAILABLE");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const days = await recalculateEmployeeAttendanceInTx(client, employeeId);
    await client.query("COMMIT");
    return days;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function recalculateEmployeeAttendanceInTx(
  client: import("pg").PoolClient,
  employeeId: string
): Promise<number> {
  // Classify valid walk-up punches (inOutState=255 stored as UNKNOWN during unmapped staging)
  // chronologically per (employee_id, work_date), leaving genuinely invalid verify modes excluded.
  const logsRes = await client.query<{
    id: number;
    work_date: string;
    punch_hm: string;
    punch_type: "IN" | "OUT" | "UNKNOWN";
    verify_mode: string;
  }>(
    `SELECT id,
            TO_CHAR(punch_time AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS work_date,
            TO_CHAR(punch_time AT TIME ZONE 'Asia/Kolkata', 'HH24:MI') AS punch_hm,
            punch_type,
            verify_mode
     FROM biometric_punch_logs
     WHERE employee_id = $1
     ORDER BY punch_time ASC`,
    [employeeId]
  );

  const VALID_MODES = new Set(["Fingerprint", "Face", "Card", "Password"]);
  const seenDateCount = new Map<string, number>();
  const punchesForCalc: Array<{
    employeeId: string;
    workDate: string;
    time: string;
    punchType: "IN" | "OUT" | "UNKNOWN";
  }> = [];

  for (const row of logsRes.rows) {
    let pType = row.punch_type;
    if (pType === "UNKNOWN" && VALID_MODES.has(row.verify_mode)) {
      const prior = seenDateCount.get(row.work_date) || 0;
      pType = prior === 0 ? "IN" : "OUT";
      await client.query(
        `UPDATE biometric_punch_logs SET punch_type = $1 WHERE id = $2`,
        [pType, row.id]
      );
    }
    if (pType === "IN" || pType === "OUT") {
      seenDateCount.set(row.work_date, (seenDateCount.get(row.work_date) || 0) + 1);
      punchesForCalc.push({
        employeeId,
        workDate: row.work_date,
        time: row.punch_hm,
        punchType: pType,
      });
    }
  }

  const calculated = calculateDailyWagesFromPunches(punchesForCalc);
  for (const row of calculated) {
    await client.query(
      `INSERT INTO attendance_wages (
         employee_id, work_date, check_in, check_out, status, source,
         shift1_completed, shift2_completed, shift1_pay, shift2_pay,
         daily_wage, shift_breakdown, missing_punch, pending_verification,
         verification_status, updated_at
       ) VALUES ($1,$2,$3,$4,'Present','Biometric',$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW())
       ON CONFLICT (employee_id, work_date) DO UPDATE SET
         check_in = EXCLUDED.check_in,
         check_out = EXCLUDED.check_out,
         shift1_completed = EXCLUDED.shift1_completed,
         shift2_completed = EXCLUDED.shift2_completed,
         shift1_pay = EXCLUDED.shift1_pay,
         shift2_pay = EXCLUDED.shift2_pay,
         daily_wage = EXCLUDED.daily_wage,
         shift_breakdown = EXCLUDED.shift_breakdown,
         missing_punch = EXCLUDED.missing_punch,
         pending_verification = EXCLUDED.pending_verification,
         verification_status = EXCLUDED.verification_status,
         updated_at = NOW()
       WHERE attendance_wages.corrected_by_admin = FALSE`,
      [
        row.employeeId,
        row.workDate,
        row.checkIn,
        row.checkOut,
        row.shift1Completed,
        row.shift2Completed,
        row.shift1Pay,
        row.shift2Pay,
        row.dailyWage,
        row.shiftBreakdown,
        row.missingPunch,
        row.pendingVerification,
        row.verificationStatus,
      ]
    );
  }
  return calculated.length;
}

export async function registerAndLinkDeviceUser(
  deviceUserRowId: number,
  actor = "admin"
) {
  const pool = db.getPool();
  if (!pool) {
    throw new Error("POSTGRES_UNAVAILABLE");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const duRes = await client.query<{
      id: number;
      biometric_pin: string;
      device_name: string;
      admin_display_name: string | null;
      matched_employee_id: string | null;
    }>(
      `SELECT id, biometric_pin, device_name, admin_display_name, matched_employee_id
       FROM biometric_device_users
       WHERE id = $1
       FOR UPDATE`,
      [deviceUserRowId]
    );
    if (duRes.rowCount === 0) {
      throw new Error("DEVICE_USER_NOT_FOUND");
    }
    const du = duRes.rows[0];
    if (du.matched_employee_id) {
      await client.query("COMMIT");
      return {
        ok: true,
        alreadyMapped: true,
        deviceUserId: du.id,
        biometricPin: du.biometric_pin,
        matchedEmployeeId: du.matched_employee_id,
        relinkedPunches: 0,
        recalculatedDays: 0,
      };
    }

    const pin = du.biometric_pin.trim();
    const displayName =
      (du.admin_display_name || "").trim() ||
      (du.device_name || "").trim() ||
      `Device User #${pin}`;

    // Check if an employee with this biometric_id already exists
    const existingByBio = await client.query<{ id: string; full_name: string }>(
      `SELECT id, full_name FROM employees WHERE biometric_id = $1`,
      [pin]
    );

    let employeeId: string;
    let created = false;
    if (existingByBio.rowCount && existingByBio.rows[0]) {
      employeeId = existingByBio.rows[0].id;
    } else {
      const baseCode = /^\d+$/.test(pin)
        ? `VSG${pin.padStart(3, "0")}`
        : `VSG-${pin.toUpperCase()}`;
      const codeConflict = await client.query(
        `SELECT 1 FROM employees WHERE id = $1`,
        [baseCode]
      );
      employeeId =
        (codeConflict.rowCount || 0) === 0 ? baseCode : `${baseCode}-${du.id}`;

      const numericPin = /^\d+$/.test(pin) ? Number(pin) : null;
      const rNoTaken =
        numericPin !== null
          ? ((
              await client.query(`SELECT 1 FROM employees WHERE r_no = $1`, [
                numericPin,
              ])
            ).rowCount || 0) > 0
          : true;

      // Do not invent phone, salary, department, or historical joining dates.
      await client.query(
        `INSERT INTO employees (
           id, r_no, full_name, phone, address, department, designation,
           joining_date, biometric_id, monthly_salary, status
         ) VALUES ($1, $2, $3, '', '', 'Pending Setup', 'Pending Setup', CURRENT_DATE, $4, 0, 'Active')`,
        [employeeId, rNoTaken ? null : numericPin, displayName, pin]
      );
      created = true;
    }

    await client.query(
      `UPDATE biometric_device_users
       SET matched_employee_id = $1,
           mapping_status = 'Mapped',
           updated_at = NOW()
       WHERE id = $2`,
      [employeeId, du.id]
    );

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
      [employeeId, displayName, `UNMAPPED:${pin}`]
    );

    const recalculatedDays = await recalculateEmployeeAttendanceInTx(
      client,
      employeeId
    );

    await client.query(
      `INSERT INTO audit_logs (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'BIOMETRIC_USER_REGISTERED', 'employees', $2, $3::jsonb)`,
      [
        actor,
        employeeId,
        JSON.stringify({
          deviceUserRowId: du.id,
          biometricPin: pin,
          created,
          relinkedPunches: relink.rowCount || 0,
          recalculatedDays,
        }),
      ]
    ).catch(() => undefined);

    await client.query("COMMIT");
    return {
      ok: true,
      alreadyMapped: false,
      created,
      deviceUserId: du.id,
      biometricPin: pin,
      matchedEmployeeId: employeeId,
      fullName: displayName,
      relinkedPunches: relink.rowCount || 0,
      recalculatedDays,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function registerAllUnmappedDeviceUsers(actor = "admin") {
  const pool = db.getPool();
  if (!pool) {
    throw new Error("POSTGRES_UNAVAILABLE");
  }
  const unmapped = await pool.query<{ id: number }>(
    `SELECT id FROM biometric_device_users
     WHERE matched_employee_id IS NULL AND device_status = 'Active'
     ORDER BY CASE WHEN biometric_pin ~ '^\\d+$' THEN biometric_pin::int ELSE 999999 END ASC, id ASC`
  );
  const results = [];
  for (const row of unmapped.rows) {
    results.push(await registerAndLinkDeviceUser(row.id, actor));
  }
  return {
    ok: true,
    registeredCount: results.filter((r) => !r.alreadyMapped).length,
    results,
  };
}
