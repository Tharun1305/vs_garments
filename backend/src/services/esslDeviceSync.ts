import { db } from "../config/database.js";
import { fetchAllFromEsslDevice, type EsslDeviceInfo } from "./esslTcpClient.js";
import {
  calculateDailyWagesFromPunches,
  type RawPunchInput,
} from "./wageCalculator.js";

export interface UnmappedDeviceUser {
  pin: string;
  deviceName: string;
  role: number;
  punchCount: number;
}

export interface EsslSyncSummary {
  host: string;
  port: number;
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  deviceInfo: EsslDeviceInfo;
  usersFetched: number;
  rawLogsFetched: number;
  mappedEmployees: number;
  mappedPunches: number;
  punchLogsInserted: number;
  punchLogsDuplicateSkipped: number;
  unmappedPunchesStaged: number;
  dailyAttendanceCalculated: number;
  attendanceRowsInserted: number;
  attendanceRowsUpdated: number;
  attendanceSkippedAdminProtected: number;
  attendanceSkippedUnchanged: number;
  unmappedDeviceUserIds: string[];
  unmappedUsers: UnmappedDeviceUser[];
  dateRange: {
    earliest: string | null;
    latest: string | null;
  };
  errors: string[];
}

export async function syncEsslDeviceToDatabase(options?: {
  host?: string;
  port?: number;
  commKey?: number;
  deviceId?: string;
  sinceDate?: string;
  saveToDb?: boolean;
}): Promise<EsslSyncSummary> {
  const startedAt = new Date().toISOString();
  const host = options?.host || "192.168.1.201";
  const port = options?.port ?? 4370;
  const commKey = options?.commKey ?? 0;
  const deviceId = options?.deviceId || "DEV-001";
  const saveToDb = options?.saveToDb ?? true;
  const errors: string[] = [];

  const { info, users, attendances } = await fetchAllFromEsslDevice(
    host,
    port,
    commKey
  );

  const filteredLogs = options?.sinceDate
    ? attendances.filter((a) => a.workDate >= options.sinceDate!)
    : attendances;

  const pool = db.getPool();
  if (!pool) {
    throw new Error("PostgreSQL is not connected. Check DATABASE_URL in backend/.env.");
  }

  const empRes = await pool.query<{
    id: string;
    r_no: number | null;
    biometric_id: string | null;
  }>(`SELECT id, r_no, biometric_id FROM employees`);

  const userToEmpId = new Map<string, string>();
  for (const emp of empRes.rows) {
    userToEmpId.set(emp.id.toUpperCase(), emp.id);
    if (emp.r_no != null) {
      userToEmpId.set(String(emp.r_no), emp.id);
    }
    if (emp.biometric_id) {
      userToEmpId.set(emp.biometric_id.toUpperCase(), emp.id);
    }
  }

  const deviceUserMap = new Map<string, { name: string; role: number }>();
  for (const u of users) {
    deviceUserMap.set(u.userId.trim(), { name: u.name, role: u.role });
  }

  const mappedPunches: RawPunchInput[] = [];
  const unmappedPunches: Array<{
    pin: string;
    workDate: string;
    time: string;
    second: number;
    punchType: string;
    verifyMode: string;
  }> = [];
  const unmappedCounts = new Map<string, number>();
  const mappedEmpSet = new Set<string>();

  for (const log of filteredLogs) {
    const key = log.deviceUserId.trim();
    const empId =
      userToEmpId.get(key.toUpperCase()) ||
      userToEmpId.get(String(Number(key))) ||
      (Number.isFinite(Number(key))
        ? userToEmpId.get(`BIO-${1000 + Number(key)}`)
        : undefined);

    if (!empId) {
      unmappedCounts.set(key, (unmappedCounts.get(key) || 0) + 1);
      unmappedPunches.push({
        pin: key,
        workDate: log.workDate,
        time: log.time,
        second: log.second,
        punchType: log.punchType,
        verifyMode: log.verifyMode,
      });
      continue;
    }

    mappedEmpSet.add(empId);
    mappedPunches.push({
      employeeId: empId,
      workDate: log.workDate,
      time: log.time,
      second: log.second,
      punchType: log.punchType,
      verifyMode: log.verifyMode,
    });
  }

  // Include enrolled unmapped users even if 0 punches
  const allUnmappedPins = new Set<string>([
    ...Array.from(unmappedCounts.keys()),
    ...users
      .map((u) => u.userId.trim())
      .filter(
        (key) =>
          !userToEmpId.get(key.toUpperCase()) &&
          !userToEmpId.get(String(Number(key))) &&
          !(Number.isFinite(Number(key)) && userToEmpId.get(`BIO-${1000 + Number(key)}`))
      ),
  ]);

  const unmappedUsers: UnmappedDeviceUser[] = Array.from(allUnmappedPins)
    .sort((a, b) => Number(a) - Number(b))
    .map((pin) => ({
      pin,
      deviceName: deviceUserMap.get(pin)?.name || "",
      role: deviceUserMap.get(pin)?.role ?? 0,
      punchCount: unmappedCounts.get(pin) || 0,
    }));

  const calculated = calculateDailyWagesFromPunches(mappedPunches);

  // Deduplicate incoming punches for accurate dry-run & batching
  const uniquePunchMap = new Map<string, RawPunchInput>();
  for (const p of mappedPunches) {
    const k = `${p.employeeId}::${p.workDate} ${p.time}`;
    if (!uniquePunchMap.has(k)) uniquePunchMap.set(k, p);
  }
  const uniquePunches = Array.from(uniquePunchMap.values());

  let punchLogsInserted = 0;
  let punchLogsDuplicateSkipped = 0;
  let unmappedPunchesStaged = 0;
  let attendanceRowsInserted = 0;
  let attendanceRowsUpdated = 0;
  let attendanceSkippedAdminProtected = 0;
  let attendanceSkippedUnchanged = 0;

  if (!saveToDb) {
    // Dry-run: compare against existing PostgreSQL rows without writing
    const existingPunchRes = await pool.query<{ punch_key: string }>(
      `SELECT employee_id || '::' || TO_CHAR(punch_time AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') AS punch_key
       FROM biometric_punch_logs
       WHERE device_id = $1`,
      [deviceId]
    );
    const existingPunchKeys = new Set(existingPunchRes.rows.map((r) => r.punch_key));
    for (const k of uniquePunchMap.keys()) {
      if (existingPunchKeys.has(k)) punchLogsDuplicateSkipped++;
      else punchLogsInserted++;
    }

    const existingAttRes = await pool.query<{
      employee_id: string;
      work_date: string;
      check_in: string;
      check_out: string;
      daily_wage: number;
      corrected_by_admin: boolean;
    }>(
      `SELECT employee_id, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date,
              check_in, check_out, daily_wage, corrected_by_admin
       FROM attendance_wages`
    );
    const existingAttMap = new Map(
      existingAttRes.rows.map((r) => [`${r.employee_id}::${r.work_date}`, r])
    );

    for (const row of calculated) {
      const cur = existingAttMap.get(`${row.employeeId}::${row.workDate}`);
      if (!cur) {
        attendanceRowsInserted++;
      } else if (cur.corrected_by_admin) {
        attendanceSkippedAdminProtected++;
      } else if (
        cur.check_in !== row.checkIn ||
        cur.check_out !== row.checkOut ||
        Number(cur.daily_wage) !== row.dailyWage
      ) {
        attendanceRowsUpdated++;
      } else {
        attendanceSkippedUnchanged++;
      }
    }
  } else {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // 1. Insert mapped punches (ON CONFLICT DO NOTHING prevents duplicates)
      const BATCH = 2000;
      for (let i = 0; i < uniquePunches.length; i += BATCH) {
        const slice = uniquePunches.slice(i, i + BATCH);
        const deviceIds: string[] = [];
        const empIds: string[] = [];
        const bioIds: string[] = [];
        const punchTimes: string[] = [];
        const punchTypes: string[] = [];
        const verifyModes: string[] = [];

        for (const p of slice) {
          deviceIds.push(deviceId);
          empIds.push(p.employeeId);
          bioIds.push(p.employeeId);
          const sec = String(p.second ?? 0).padStart(2, "0");
          punchTimes.push(`${p.workDate} ${p.time}:${sec}+05:30`);
          punchTypes.push(p.punchType || "UNKNOWN");
          verifyModes.push(p.verifyMode || "Unknown");
        }

        const insRes = await client.query(
          `INSERT INTO biometric_punch_logs (device_id, employee_id, biometric_id, punch_time, punch_type, verify_mode)
           SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::timestamptz[], $5::text[], $6::text[])
           ON CONFLICT (device_id, employee_id, punch_time) DO NOTHING`,
          [deviceIds, empIds, bioIds, punchTimes, punchTypes, verifyModes]
        );
        const inserted = insRes.rowCount || 0;
        punchLogsInserted += inserted;
        punchLogsDuplicateSkipped += slice.length - inserted;
      }

      // 2. Preserve unmapped punches in biometric_punch_logs under UNMAPPED:<pin>
      for (let i = 0; i < unmappedPunches.length; i += BATCH) {
        const slice = unmappedPunches.slice(i, i + BATCH);
        const deviceIds: string[] = [];
        const empIds: string[] = [];
        const bioIds: string[] = [];
        const punchTimes: string[] = [];
        const punchTypes: string[] = [];
        const verifyModes: string[] = [];
        const empNames: string[] = [];

        for (const p of slice) {
          deviceIds.push(deviceId);
          empIds.push(`UNMAPPED:${p.pin}`);
          bioIds.push(p.pin);
          const sec = String(p.second ?? 0).padStart(2, "0");
          punchTimes.push(`${p.workDate} ${p.time}:${sec}+05:30`);
          punchTypes.push(p.punchType || "UNKNOWN");
          verifyModes.push(p.verifyMode || "Unknown");
          empNames.push(deviceUserMap.get(p.pin)?.name || `Device User #${p.pin}`);
        }

        const unmappedRes = await client.query(
          `INSERT INTO biometric_punch_logs (device_id, employee_id, biometric_id, punch_time, punch_type, verify_mode, employee_name)
           SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::timestamptz[], $5::text[], $6::text[], $7::text[])
           ON CONFLICT (device_id, employee_id, punch_time) DO NOTHING`,
          [deviceIds, empIds, bioIds, punchTimes, punchTypes, verifyModes, empNames]
        );
        unmappedPunchesStaged += unmappedRes.rowCount || 0;
      }

      // 3. Upsert daily attendance_wages, protecting corrected_by_admin = TRUE
      const ATT_BATCH = 500;
      for (let i = 0; i < calculated.length; i += ATT_BATCH) {
        const slice = calculated.slice(i, i + ATT_BATCH);
        const empIds: string[] = [];
        const workDates: string[] = [];
        const checkIns: string[] = [];
        const checkOuts: string[] = [];
        const s1Comp: boolean[] = [];
        const s2Comp: boolean[] = [];
        const s1Pay: number[] = [];
        const s2Pay: number[] = [];
        const dailyWages: number[] = [];
        const breakdowns: string[] = [];
        const missing: boolean[] = [];
        const pending: boolean[] = [];
        const verif: string[] = [];

        for (const r of slice) {
          empIds.push(r.employeeId);
          workDates.push(r.workDate);
          checkIns.push(r.checkIn);
          checkOuts.push(r.checkOut);
          s1Comp.push(r.shift1Completed);
          s2Comp.push(r.shift2Completed);
          s1Pay.push(r.shift1Pay);
          s2Pay.push(r.shift2Pay);
          dailyWages.push(r.dailyWage);
          breakdowns.push(r.shiftBreakdown);
          missing.push(r.missingPunch);
          pending.push(r.pendingVerification);
          verif.push(r.verificationStatus);
        }

        const attRes = await client.query<{ inserted: boolean }>(
          `INSERT INTO attendance_wages (
             employee_id, work_date, check_in, check_out, status, source,
             shift1_completed, shift2_completed, shift1_pay, shift2_pay,
             daily_wage, shift_breakdown, missing_punch, pending_verification,
             verification_status, updated_at
           )
           SELECT emp_id, w_date::date, c_in, c_out, 'Present', 'Biometric',
                  s1_c, s2_c, s1_p, s2_p, d_w, brk, mis, pen, ver, NOW()
           FROM UNNEST(
             $1::text[], $2::text[], $3::text[], $4::text[],
             $5::boolean[], $6::boolean[], $7::int[], $8::int[],
             $9::int[], $10::text[], $11::boolean[], $12::boolean[], $13::text[]
           ) AS t(emp_id, w_date, c_in, c_out, s1_c, s2_c, s1_p, s2_p, d_w, brk, mis, pen, ver)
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
           WHERE attendance_wages.corrected_by_admin = FALSE
             AND (
               attendance_wages.check_in IS DISTINCT FROM EXCLUDED.check_in OR
               attendance_wages.check_out IS DISTINCT FROM EXCLUDED.check_out OR
               attendance_wages.daily_wage IS DISTINCT FROM EXCLUDED.daily_wage
             )
           RETURNING (xmax = 0) AS inserted`,
          [
            empIds,
            workDates,
            checkIns,
            checkOuts,
            s1Comp,
            s2Comp,
            s1Pay,
            s2Pay,
            dailyWages,
            breakdowns,
            missing,
            pending,
            verif,
          ]
        );
        for (const r of attRes.rows) {
          if (r.inserted) attendanceRowsInserted++;
          else attendanceRowsUpdated++;
        }
        attendanceSkippedUnchanged += slice.length - attRes.rows.length;
      }

      await client.query(
        `UPDATE biometric_devices
         SET status = 'Connected',
             last_sync = NOW(),
             total_punch_records = $3,
             updated_at = NOW()
         WHERE ip_address = $1 OR id = $2 OR device_id = $2`,
        [host, deviceId, filteredLogs.length]
      );

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  let earliest: string | null = null;
  let latest: string | null = null;
  for (const log of filteredLogs) {
    if (!earliest || log.workDate < earliest) earliest = log.workDate;
    if (!latest || log.workDate > latest) latest = log.workDate;
  }

  return {
    host,
    port,
    dryRun: !saveToDb,
    startedAt,
    finishedAt: new Date().toISOString(),
    deviceInfo: info,
    usersFetched: users.length,
    rawLogsFetched: filteredLogs.length,
    mappedEmployees: mappedEmpSet.size,
    mappedPunches: mappedPunches.length,
    punchLogsInserted,
    punchLogsDuplicateSkipped,
    unmappedPunchesStaged,
    dailyAttendanceCalculated: calculated.length,
    attendanceRowsInserted,
    attendanceRowsUpdated,
    attendanceSkippedAdminProtected,
    attendanceSkippedUnchanged,
    unmappedDeviceUserIds: unmappedUsers.map((u) => u.pin),
    unmappedUsers,
    dateRange: { earliest, latest },
    errors,
  };
}
