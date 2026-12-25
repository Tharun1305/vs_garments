import { db } from "../config/database.js";
import {
  biometricRepo,
  type StoredAttendanceRecord,
  type StoredWeeklyReport,
} from "../db/biometric.repo.js";
import {
  type DailyEmployeeWageRow,
  type EmployeeSalaryConfig,
  type EmployeeShiftAssignment,
  type RawPunchInput,
  DEFAULT_SHIFT_WAGE_RULES,
  calculateDailyWagesFromPunches,
  calculateShiftWage,
} from "./wageCalculator.js";

export async function loadEmployeeSalaryMap(
  client: import("pg").PoolClient,
  employeeIds: string[]
): Promise<Map<string, EmployeeSalaryConfig>> {
  const map = new Map<string, EmployeeSalaryConfig>();
  if (employeeIds.length === 0) return map;
  const res = await client.query<{
    id: string;
    shift_assignment: EmployeeShiftAssignment | null;
    shift1_salary: string | number | null;
    shift2_salary: string | number | null;
    full_shift_salary: string | number | null;
    half_shift_salary: string | number | null;
    salary_effective_date: string | null;
    attendance_only: boolean | null;
  }>(
    `SELECT id,
            shift_assignment,
            shift1_salary,
            shift2_salary,
            full_shift_salary,
            half_shift_salary,
            TO_CHAR(salary_effective_date, 'YYYY-MM-DD') AS salary_effective_date,
            COALESCE(attendance_only, FALSE) AS attendance_only
     FROM employees
     WHERE id = ANY($1::text[])`,
    [employeeIds]
  );
  for (const r of res.rows) {
    map.set(r.id, {
      shiftAssignment: r.shift_assignment ?? null,
      shift1Salary: r.shift1_salary != null ? Number(r.shift1_salary) : null,
      shift2Salary: r.shift2_salary != null ? Number(r.shift2_salary) : null,
      fullShiftSalary: r.full_shift_salary != null ? Number(r.full_shift_salary) : null,
      halfShiftSalary: r.half_shift_salary != null ? Number(r.half_shift_salary) : null,
      salaryEffectiveDate: r.salary_effective_date ?? null,
      attendanceOnly: Boolean(r.attendance_only),
    });
  }
  return map;
}

export async function upsertAttendanceWagesFromPunches(
  client: import("pg").PoolClient,
  punchesForCalc: RawPunchInput[]
): Promise<DailyEmployeeWageRow[]> {
  if (punchesForCalc.length === 0) return [];
  const empIds = Array.from(new Set(punchesForCalc.map((p) => p.employeeId)));
  const salaryMap = await loadEmployeeSalaryMap(client, empIds);
  const calculated = calculateDailyWagesFromPunches(
    punchesForCalc,
    DEFAULT_SHIFT_WAGE_RULES,
    salaryMap
  );

  for (const row of calculated) {
    await client.query(
      `INSERT INTO attendance_wages (
         employee_id, work_date, check_in, check_out, status, source,
         is_late, late_minutes,
         shift1_completed, shift2_completed, shift1_pay, shift2_pay,
         daily_wage, auto_calculated_wage, shift_breakdown, missing_punch, pending_verification,
         verification_status, assigned_shift, notes, updated_at
       ) VALUES ($1,$2,$3,$4,'Present','Biometric',$5,$6,$7,$8,$9,$10,$11,$17,$12,$13,$14,$15,$16,$18,NOW())
       ON CONFLICT (employee_id, work_date) DO UPDATE SET
         check_in = EXCLUDED.check_in,
         check_out = EXCLUDED.check_out,
         is_late = EXCLUDED.is_late,
         late_minutes = EXCLUDED.late_minutes,
         shift1_completed = EXCLUDED.shift1_completed,
         shift2_completed = EXCLUDED.shift2_completed,
         shift1_pay = EXCLUDED.shift1_pay,
         shift2_pay = EXCLUDED.shift2_pay,
         daily_wage = EXCLUDED.daily_wage,
         auto_calculated_wage = EXCLUDED.auto_calculated_wage,
         shift_breakdown = EXCLUDED.shift_breakdown,
         missing_punch = EXCLUDED.missing_punch,
         pending_verification = EXCLUDED.pending_verification,
         verification_status = EXCLUDED.verification_status,
         assigned_shift = EXCLUDED.assigned_shift,
         notes = EXCLUDED.notes,
         updated_at = NOW()
       WHERE attendance_wages.corrected_by_admin = FALSE`,
      [
        row.employeeId,
        row.workDate,
        row.checkIn,
        row.checkOut,
        Boolean(row.isLate),
        Number(row.lateMinutes || 0),
        row.shift1Completed,
        row.shift2Completed,
        row.shift1Pay,
        row.shift2Pay,
        row.dailyWage,
        row.shiftBreakdown,
        row.missingPunch,
        row.pendingVerification,
        row.verificationStatus,
        row.assignedShift ?? null,
        row.dailyWage,
        row.notes ?? "",
      ]
    );

    // Keep actual biometric IN/OUT times visible on admin-corrected rows WITHOUT touching any wage fields.
    await client.query(
      `UPDATE attendance_wages
       SET check_in = $1,
           check_out = $2,
           missing_punch = $3,
           updated_at = NOW()
       WHERE employee_id = $4
         AND work_date = $5::date
         AND corrected_by_admin = TRUE
         AND (
           check_in IS DISTINCT FROM $1
           OR check_out IS DISTINCT FROM $2
           OR missing_punch IS DISTINCT FROM $3
         )`,
      [row.checkIn, row.checkOut, row.missingPunch, row.employeeId, row.workDate]
    );
  }
  return calculated;
}

/**
 * Parses eSSL ADMS / USB .dat / CSV attendance export lines into normalized punches.
 * Supports formats:
 * - Tab-separated eSSL .dat: "VSG001\t2026-12-09 08:45:12\t0\t1"
 * - Comma-separated CSV: "VSG001,2026-12-09,08:45" or "VSG001,2026-12-09 08:45:12"
 */
export function parseEsslRawText(rawText: string): RawPunchInput[] {
  const punches: RawPunchInput[] = [];
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (/^(employee|emp|pin|id)[,\t]/i.test(line)) continue;
    const parts = line.includes("\t")
      ? line.split("\t").map((s) => s.trim())
      : line.split(",").map((s) => s.trim());

    if (parts.length < 2) continue;
    const employeeId = parts[0];
    if (!employeeId) continue;

    // Case 1: parts[1] = "YYYY-MM-DD HH:mm(:ss)"
    const dtMatch = parts[1].match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})(?::(\d{2}))?/);
    if (dtMatch) {
      const rawType = (parts[2] || "").toUpperCase();
      const punchType: "IN" | "OUT" | "UNKNOWN" =
        rawType === "OUT" || rawType === "1" || rawType === "2" || rawType === "5"
          ? "OUT"
          : rawType === "IN" || rawType === "0" || rawType === "3" || rawType === "4"
            ? "IN"
            : "UNKNOWN";
      const verifyMode = parts[3] || "Unknown";
      const rawInOut =
        parts[4] !== undefined && parts[4] !== "" && /^\d+$/.test(parts[4])
          ? Number(parts[4])
          : undefined;
      punches.push({
        employeeId,
        workDate: dtMatch[1],
        time: dtMatch[2],
        second: dtMatch[3] ? Number(dtMatch[3]) : 0,
        punchType,
        verifyMode,
        inOutState: rawInOut,
      });
      continue;
    }

    // Case 2: parts[1] = "YYYY-MM-DD", parts[2] = "HH:mm"
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(parts[1]) &&
      parts[2] &&
      /^\d{2}:\d{2}/.test(parts[2])
    ) {
      punches.push({
        employeeId,
        workDate: parts[1],
        time: parts[2].slice(0, 5),
        second: parts[2].length >= 8 ? Number(parts[2].slice(6, 8)) : 0,
      });
    }
  }

  return punches;
}

export type StoreBackendType = "postgresql" | "mongodb" | "local-file-fallback";

export async function mapRawPunchesToEmployees(
  punches: RawPunchInput[]
): Promise<{
  mapped: RawPunchInput[];
  unmappedPunches: RawPunchInput[];
  unmappedPins: string[];
}> {
  const pool = db.getPool();
  if (!pool) return { mapped: punches, unmappedPunches: [], unmappedPins: [] };

  const empRes = await pool.query<{
    id: string;
    r_no: number | null;
    biometric_id: string | null;
  }>(`SELECT id, r_no, biometric_id FROM employees`);

  const lookup = new Map<string, string>();
  for (const emp of empRes.rows) {
    lookup.set(emp.id.toUpperCase(), emp.id);
    if (emp.r_no != null) lookup.set(String(emp.r_no), emp.id);
    if (emp.biometric_id) lookup.set(emp.biometric_id.toUpperCase(), emp.id);
  }

  const seenPunchKeys = new Set<string>();
  const mapped: Array<RawPunchInput & { rawPin?: string }> = [];
  const unmappedPunches: RawPunchInput[] = [];
  const unmappedSet = new Set<string>();
  for (const p of punches) {
    const raw = p.employeeId.trim();
    const empId =
      lookup.get(raw.toUpperCase()) ||
      lookup.get(String(Number(raw))) ||
      (Number.isFinite(Number(raw))
        ? lookup.get(`BIO-${1000 + Number(raw)}`)
        : undefined);
    if (empId) {
      const sec = String(p.second ?? 0).padStart(2, "0");
      const dedupKey = `${empId}::${p.workDate}::${p.time.slice(0, 5)}:${sec}`;
      if (seenPunchKeys.has(dedupKey)) continue;
      seenPunchKeys.add(dedupKey);
      mapped.push({ ...p, employeeId: empId, rawPin: raw });
    } else {
      unmappedSet.add(raw);
      unmappedPunches.push(p);
    }
  }
  return { mapped, unmappedPunches, unmappedPins: Array.from(unmappedSet) };
}

export async function processAndStoreEsslPunches(
  punches: RawPunchInput[],
  deviceId = "ESSL-VSG-01",
  options?: { requirePostgres?: boolean }
): Promise<{
  processed: DailyEmployeeWageRow[];
  backend: StoreBackendType;
  committed: boolean;
  received: number;
  persisted: number;
  duplicated: number;
  unmapped: number;
  unmappedPins: string[];
}> {
  const pool = db.getPool();
  if (options?.requirePostgres && !pool) {
    throw new Error("POSTGRES_UNAVAILABLE");
  }

  const { mapped, unmappedPunches, unmappedPins } =
    await mapRawPunchesToEmployees(punches);

  let punchesForCalc = mapped;
  let persisted = 0;
  let duplicated = 0;

  if (pool) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // 1. Insert mapped punches idempotently inside the single transaction (chronological pairing for inOutState=255)
      const sortedMapped = [...mapped].sort((a, b) =>
        `${a.workDate} ${a.time}:${String(a.second ?? 0).padStart(2, "0")}`.localeCompare(
          `${b.workDate} ${b.time}:${String(b.second ?? 0).padStart(2, "0")}`
        )
      );
      const VALID_WALKUP_MODES = new Set(["Fingerprint", "Face", "Card", "Password"]);
      for (const p of sortedMapped) {
        const sec = String(p.second ?? 0).padStart(2, "0");
        const punchTime = `${p.workDate} ${p.time.slice(0, 5)}:${sec}+05:30`;
        let pType: "IN" | "OUT" | "UNKNOWN" =
          p.punchType === "OUT" ? "OUT" : p.punchType === "IN" ? "IN" : "UNKNOWN";
        const vMode = p.verifyMode || "Unknown";

        if (
          pType === "UNKNOWN" &&
          p.inOutState === 255 &&
          VALID_WALKUP_MODES.has(vMode)
        ) {
          const prior = await client.query<{ cnt: number }>(
            `SELECT count(*)::int AS cnt
             FROM biometric_punch_logs
             WHERE employee_id = $1
               AND TO_CHAR(punch_time AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') = $2
               AND punch_time < $3::timestamptz
               AND punch_type IN ('IN', 'OUT')`,
            [p.employeeId, p.workDate, punchTime]
          );
          pType = (prior.rows[0]?.cnt || 0) === 0 ? "IN" : "OUT";
        }
        p.punchType = pType;

        const bioId = ("rawPin" in p && typeof p.rawPin === "string" && p.rawPin) ? p.rawPin : p.employeeId;
        const dupCheck = await client.query<{ id: number }>(
          `SELECT id FROM biometric_punch_logs WHERE employee_id = $1 AND punch_time = $2::timestamptz LIMIT 1`,
          [p.employeeId, punchTime]
        );
        if (dupCheck.rows.length > 0) {
          duplicated++;
          continue;
        }
        const ins = await client.query(
          `INSERT INTO biometric_punch_logs (device_id, employee_id, biometric_id, punch_time, punch_type, verify_mode)
           VALUES ($1, $2, $3, $4::timestamptz, $5, $6)
           ON CONFLICT (device_id, employee_id, punch_time) DO NOTHING`,
          [deviceId, p.employeeId, bioId, punchTime, pType, vMode]
        );
        if ((ins.rowCount || 0) > 0) persisted++;
        else duplicated++;
      }

      // 2. Stage unmapped punches safely in biometric_punch_logs
      for (const u of unmappedPunches) {
        const sec = String(u.second ?? 0).padStart(2, "0");
        const punchTime = `${u.workDate} ${u.time.slice(0, 5)}:${sec}+05:30`;
        const pType =
          u.punchType === "OUT" ? "OUT" : u.punchType === "IN" ? "IN" : "UNKNOWN";
        const vMode = u.verifyMode || "Unknown";
        const unmappedLabel =
          u.inOutState === 255
            ? `Unmapped PIN #${u.employeeId} (inOutState=255)`
            : `Unmapped PIN #${u.employeeId}`;
        const ins = await client.query(
          `INSERT INTO biometric_punch_logs (device_id, employee_id, biometric_id, punch_time, punch_type, verify_mode, employee_name)
           VALUES ($1, $2, $3, $4::timestamptz, $5, $6, $7)
           ON CONFLICT (device_id, employee_id, punch_time) DO NOTHING`,
          [
            deviceId,
            `UNMAPPED:${u.employeeId}`,
            u.employeeId,
            punchTime,
            pType,
            vMode,
            unmappedLabel,
          ]
        );
        if ((ins.rowCount || 0) > 0) persisted++;
        else duplicated++;
      }

      // 3. Query full-day punches for affected (employee_id, work_date) inside SAME transaction
      if (mapped.length > 0) {
        const affectedDates = Array.from(new Set(mapped.map((p) => p.workDate)));
        const affectedEmps = Array.from(new Set(mapped.map((p) => p.employeeId)));
        const existingRes = await client.query<{
          employee_id: string;
          work_date: string;
          punch_hm: string;
        }>(
          `SELECT employee_id,
                  TO_CHAR(punch_time AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS work_date,
                  TO_CHAR(punch_time AT TIME ZONE 'Asia/Kolkata', 'HH24:MI') AS punch_hm
           FROM biometric_punch_logs
           WHERE employee_id = ANY($1::text[])
             AND punch_type IN ('IN', 'OUT')
             AND TO_CHAR(punch_time AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') = ANY($2::text[])
           ORDER BY punch_time ASC`,
          [affectedEmps, affectedDates]
        );
        const affectedKeys = new Set(
          mapped
            .filter((p) => p.punchType !== "UNKNOWN")
            .map((p) => `${p.employeeId}::${p.workDate}`)
        );
        const merged = existingRes.rows
          .filter((r) => affectedKeys.has(`${r.employee_id}::${r.work_date}`))
          .map((r) => ({
            employeeId: r.employee_id,
            workDate: r.work_date,
            time: r.punch_hm,
          }));
        punchesForCalc = merged;
      }

      const calculated = await upsertAttendanceWagesFromPunches(client, punchesForCalc);

      await client.query("COMMIT");
      return {
        processed: calculated,
        backend: "postgresql",
        committed: true,
        received: punches.length,
        persisted,
        duplicated,
        unmapped: unmappedPunches.length,
        unmappedPins,
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  const calculated = calculateDailyWagesFromPunches(punchesForCalc);
  const backend = await biometricRepo.savePunchesAndWages(
    mapped,
    calculated,
    deviceId
  );
  return {
    processed: calculated,
    backend,
    committed: false,
    received: punches.length,
    persisted: 0,
    duplicated: 0,
    unmapped: unmappedPunches.length,
    unmappedPins,
  };
}

export async function syncStateToStore(
  attendanceRecords: StoredAttendanceRecord[],
  weeklyReports: StoredWeeklyReport[]
): Promise<{ backend: StoreBackendType }> {
  return biometricRepo.upsertState(attendanceRecords, weeklyReports);
}

export async function getWeeklyReportsFromStore(): Promise<{
  backend: StoreBackendType;
  reports: StoredWeeklyReport[];
}> {
  return biometricRepo.getWeeklyReports();
}

export async function verifyAndRecalculateAttendance(input: {
  employeeId: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status?: string;
  approvedWage?: number;
  notes?: string;
}): Promise<{
  backend: StoreBackendType;
  record: StoredAttendanceRecord;
}> {
  const status = input.status || "Present";
  const wage = calculateShiftWage(
    input.checkIn,
    input.checkOut,
    status,
    undefined,
    {
      employeeId: input.employeeId,
      verificationStatus: "Verified",
      approvedWage: input.approvedWage,
    }
  );
  const record: StoredAttendanceRecord = {
    employeeId: input.employeeId,
    date: input.date,
    checkIn: input.checkIn || "",
    checkOut: input.checkOut || "",
    status,
    source: "Manual",
    dailyWage: wage.dailyWage,
    shiftBreakdown: wage.shiftBreakdown,
    missingPunch: wage.missingPunch,
    pendingVerification: wage.pendingVerification,
    verificationStatus: "Verified",
    approvedWage: input.approvedWage,
    correctedByAdmin: true,
    notes: input.notes || "Verified by Admin",
    updatedAt: new Date().toISOString(),
  };

  const backend = await biometricRepo.saveVerifiedRecord(record);
  return { backend, record };
}

export async function getBiometricStoreStatus(): Promise<{
  backend: StoreBackendType;
  attendanceCount: number;
  weeklyReportsCount: number;
}> {
  return biometricRepo.getStatus();
}
