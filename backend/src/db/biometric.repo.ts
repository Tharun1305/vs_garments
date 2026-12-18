import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "../config/database.js";
import { mongo } from "../config/mongo.js";
import type { DailyEmployeeWageRow, RawPunchInput } from "../services/wageCalculator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FALLBACK_DIR = path.resolve(__dirname, "../../.cache");
const FALLBACK_FILE = path.join(FALLBACK_DIR, "biometric-store.json");

export interface StoredAttendanceRecord {
  employeeId: string;
  date: string;
  checkIn: string;
  checkOut: string;
  status: string;
  source: string;
  dailyWage: number;
  shiftBreakdown: string;
  missingPunch: boolean;
  pendingVerification: boolean;
  verificationStatus: "Verified" | "Pending";
  approvedWage?: number;
  correctedByAdmin?: boolean;
  notes?: string;
  updatedAt?: string;
}

export interface StoredWeeklyReport {
  id: string;
  weekStart: string;
  weekEnd: string;
  isCurrentWeek: boolean;
  totalPayable: number;
  totalDayShifts: number;
  totalFullDays: number;
  pendingVerifications: number;
  missingPunches: number;
  employees: unknown[];
  updatedAt: string;
}

interface LocalFallbackStore {
  attendanceRecords: StoredAttendanceRecord[];
  weeklyReports: StoredWeeklyReport[];
  lastSyncAt: string | null;
}

function readLocalStore(): LocalFallbackStore {
  try {
    if (!fs.existsSync(FALLBACK_FILE)) {
      return { attendanceRecords: [], weeklyReports: [], lastSyncAt: null };
    }
    const raw = fs.readFileSync(FALLBACK_FILE, "utf-8");
    return JSON.parse(raw) as LocalFallbackStore;
  } catch {
    return { attendanceRecords: [], weeklyReports: [], lastSyncAt: null };
  }
}

function writeLocalStore(store: LocalFallbackStore): void {
  try {
    fs.mkdirSync(FALLBACK_DIR, { recursive: true });
    fs.writeFileSync(FALLBACK_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch {
    // ignore fallback write errors
  }
}

export const biometricRepo = {
  async savePunchesAndWages(
    punches: RawPunchInput[],
    calculated: DailyEmployeeWageRow[],
    deviceId: string
  ): Promise<"postgresql" | "mongodb" | "local-file-fallback"> {
    const nowIso = new Date().toISOString();
    const pool = db.getPool();
    if (pool) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (const p of punches) {
          const sec = String(p.second ?? 0).padStart(2, "0");
          const punchTime = `${p.workDate} ${p.time.slice(0, 5)}:${sec}+05:30`;
          const pType =
            p.punchType === "OUT"
              ? "OUT"
              : p.punchType === "IN"
                ? "IN"
                : "UNKNOWN";
          const vMode = p.verifyMode || "Unknown";
          await client.query(
            `INSERT INTO biometric_punch_logs (device_id, employee_id, biometric_id, punch_time, punch_type, verify_mode)
             VALUES ($1, $2, $2, $3::timestamptz, $4, $5)
             ON CONFLICT (device_id, employee_id, punch_time) DO NOTHING`,
            [deviceId, p.employeeId, punchTime, pType, vMode]
          );
        }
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
        await client.query("COMMIT");
        return "postgresql";
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }

    const punchCol = mongo.getCollection("biometric_punch_logs");
    const attCol = mongo.getCollection<StoredAttendanceRecord>("attendance_records");

    if (punchCol && attCol) {
      for (const p of punches) {
        const punchTime = `${p.workDate} ${p.time.slice(0, 5)}:00`;
        await punchCol
          .updateOne(
            { deviceId, employeeId: p.employeeId, punchTime },
            {
              $setOnInsert: {
                deviceId,
                employeeId: p.employeeId,
                punchTime,
                createdAt: nowIso,
              },
            },
            { upsert: true }
          )
          .catch(() => undefined);
      }

      for (const row of calculated) {
        await attCol.updateOne(
          { employeeId: row.employeeId, date: row.workDate },
          {
            $set: {
              employeeId: row.employeeId,
              date: row.workDate,
              checkIn: row.checkIn,
              checkOut: row.checkOut,
              status: "Present",
              source: "Biometric",
              dailyWage: row.dailyWage,
              shiftBreakdown: row.shiftBreakdown,
              missingPunch: row.missingPunch,
              pendingVerification: row.pendingVerification,
              verificationStatus: row.verificationStatus,
              updatedAt: nowIso,
            },
          },
          { upsert: true }
        );
      }

      return "mongodb";
    }

    const store = readLocalStore();
    const map = new Map(
      store.attendanceRecords.map((r) => [`${r.employeeId}::${r.date}`, r])
    );
    for (const row of calculated) {
      map.set(`${row.employeeId}::${row.workDate}`, {
        employeeId: row.employeeId,
        date: row.workDate,
        checkIn: row.checkIn,
        checkOut: row.checkOut,
        status: "Present",
        source: "Biometric",
        dailyWage: row.dailyWage,
        shiftBreakdown: row.shiftBreakdown,
        missingPunch: row.missingPunch,
        pendingVerification: row.pendingVerification,
        verificationStatus: row.verificationStatus,
        updatedAt: nowIso,
      });
    }
    store.attendanceRecords = Array.from(map.values());
    store.lastSyncAt = nowIso;
    writeLocalStore(store);

    return "local-file-fallback";
  },

  async upsertState(
    attendanceRecords: StoredAttendanceRecord[],
    weeklyReports: StoredWeeklyReport[]
  ): Promise<{ backend: "postgresql" | "mongodb" | "local-file-fallback" }> {
    const nowIso = new Date().toISOString();
    const pool = db.getPool();
    if (pool) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (const rec of attendanceRecords) {
          await client.query(
            `INSERT INTO attendance_wages (
              employee_id, work_date, check_in, check_out, status, source,
              daily_wage, shift_breakdown, missing_punch, pending_verification,
              verification_status, approved_wage, corrected_by_admin, notes, updated_at
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NOW())
            ON CONFLICT (employee_id, work_date) DO UPDATE SET
              check_in = EXCLUDED.check_in,
              check_out = EXCLUDED.check_out,
              status = EXCLUDED.status,
              source = EXCLUDED.source,
              daily_wage = EXCLUDED.daily_wage,
              shift_breakdown = EXCLUDED.shift_breakdown,
              missing_punch = EXCLUDED.missing_punch,
              pending_verification = EXCLUDED.pending_verification,
              verification_status = EXCLUDED.verification_status,
              approved_wage = EXCLUDED.approved_wage,
              corrected_by_admin = EXCLUDED.corrected_by_admin,
              notes = EXCLUDED.notes,
              updated_at = NOW()
            WHERE attendance_wages.corrected_by_admin = FALSE`,
            [
              rec.employeeId,
              rec.date,
              rec.checkIn || "",
              rec.checkOut || "",
              rec.status || "Present",
              rec.source || "Manual",
              rec.dailyWage ?? 0,
              rec.shiftBreakdown || "None",
              Boolean(rec.missingPunch),
              Boolean(rec.pendingVerification),
              rec.verificationStatus || "Verified",
              rec.approvedWage ?? null,
              Boolean(rec.correctedByAdmin),
              rec.notes || "",
            ]
          );
        }
        for (const rep of weeklyReports) {
          await client.query(
            `INSERT INTO weekly_salary_reports (
              week_start, week_end, total_payable, total_day_shifts, total_full_days,
              pending_verifications, missing_punches, report_json, updated_at
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,NOW())
            ON CONFLICT (week_start) DO UPDATE SET
              week_end = EXCLUDED.week_end,
              total_payable = EXCLUDED.total_payable,
              total_day_shifts = EXCLUDED.total_day_shifts,
              total_full_days = EXCLUDED.total_full_days,
              pending_verifications = EXCLUDED.pending_verifications,
              missing_punches = EXCLUDED.missing_punches,
              report_json = EXCLUDED.report_json,
              updated_at = NOW()`,
            [
              rep.weekStart,
              rep.weekEnd,
              rep.totalPayable,
              rep.totalDayShifts,
              rep.totalFullDays,
              rep.pendingVerifications,
              rep.missingPunches,
              JSON.stringify(rep.employees || []),
            ]
          );
        }
        await client.query("COMMIT");
        return { backend: "postgresql" };
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }

    const attCol = mongo.getCollection<StoredAttendanceRecord>("attendance_records");
    const weekCol = mongo.getCollection<StoredWeeklyReport>("weekly_salary_reports");

    if (attCol && weekCol) {
      if (attendanceRecords.length > 0) {
        const bulkAtt = attendanceRecords.map((rec) => ({
          updateOne: {
            filter: { employeeId: rec.employeeId, date: rec.date },
            update: { $set: { ...rec, updatedAt: nowIso } },
            upsert: true,
          },
        }));
        await attCol.bulkWrite(bulkAtt, { ordered: false });
      }

      if (weeklyReports.length > 0) {
        const bulkWeek = weeklyReports.map((rep) => ({
          updateOne: {
            filter: { weekStart: rep.weekStart },
            update: { $set: { ...rep, updatedAt: nowIso } },
            upsert: true,
          },
        }));
        await weekCol.bulkWrite(bulkWeek, { ordered: false });
      }

      return { backend: "mongodb" };
    }

    const store = readLocalStore();
    const attMap = new Map(
      store.attendanceRecords.map((r) => [`${r.employeeId}::${r.date}`, r])
    );
    for (const rec of attendanceRecords) {
      attMap.set(`${rec.employeeId}::${rec.date}`, { ...rec, updatedAt: nowIso });
    }
    const weekMap = new Map(store.weeklyReports.map((w) => [w.weekStart, w]));
    for (const rep of weeklyReports) {
      weekMap.set(rep.weekStart, { ...rep, updatedAt: nowIso });
    }
    store.attendanceRecords = Array.from(attMap.values());
    store.weeklyReports = Array.from(weekMap.values()).sort((a, b) =>
      b.weekStart.localeCompare(a.weekStart)
    );
    store.lastSyncAt = nowIso;
    writeLocalStore(store);

    return { backend: "local-file-fallback" };
  },

  async getWeeklyReports(): Promise<{
    backend: "postgresql" | "mongodb" | "local-file-fallback";
    reports: StoredWeeklyReport[];
  }> {
    const pool = db.getPool();
    if (pool) {
      const res = await pool.query(`SELECT * FROM weekly_salary_reports ORDER BY week_start DESC`);
      const reports: StoredWeeklyReport[] = res.rows.map((r) => ({
        id: `WEEK-${String(r.week_start).slice(0, 10)}`,
        weekStart: r.week_start instanceof Date ? r.week_start.toISOString().slice(0, 10) : String(r.week_start).slice(0, 10),
        weekEnd: r.week_end instanceof Date ? r.week_end.toISOString().slice(0, 10) : String(r.week_end).slice(0, 10),
        isCurrentWeek: false,
        totalPayable: Number(r.total_payable || 0),
        totalDayShifts: Number(r.total_day_shifts || 0),
        totalFullDays: Number(r.total_full_days || 0),
        pendingVerifications: Number(r.pending_verifications || 0),
        missingPunches: Number(r.missing_punches || 0),
        employees: Array.isArray(r.report_json) ? r.report_json : [],
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
      }));
      return { backend: "postgresql", reports };
    }

    const weekCol = mongo.getCollection<StoredWeeklyReport>("weekly_salary_reports");
    if (weekCol) {
      const reports = await weekCol
        .find({}, { projection: { _id: 0 } })
        .sort({ weekStart: -1 })
        .toArray();
      return { backend: "mongodb", reports };
    }
    const store = readLocalStore();
    return { backend: "local-file-fallback", reports: store.weeklyReports };
  },

  async saveVerifiedRecord(
    record: StoredAttendanceRecord
  ): Promise<"postgresql" | "mongodb" | "local-file-fallback"> {
    const pool = db.getPool();
    if (pool) {
      await pool.query(
        `INSERT INTO attendance_wages (
          employee_id, work_date, check_in, check_out, status, source,
          daily_wage, shift_breakdown, missing_punch, pending_verification,
          verification_status, approved_wage, corrected_by_admin, notes, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NOW())
        ON CONFLICT (employee_id, work_date) DO UPDATE SET
          check_in = EXCLUDED.check_in,
          check_out = EXCLUDED.check_out,
          status = EXCLUDED.status,
          source = EXCLUDED.source,
          daily_wage = EXCLUDED.daily_wage,
          shift_breakdown = EXCLUDED.shift_breakdown,
          missing_punch = EXCLUDED.missing_punch,
          pending_verification = EXCLUDED.pending_verification,
          verification_status = EXCLUDED.verification_status,
          approved_wage = EXCLUDED.approved_wage,
          corrected_by_admin = EXCLUDED.corrected_by_admin,
          notes = EXCLUDED.notes,
          updated_at = NOW()`,
        [
          record.employeeId,
          record.date,
          record.checkIn || "",
          record.checkOut || "",
          record.status || "Present",
          record.source || "Manual",
          record.dailyWage ?? 0,
          record.shiftBreakdown || "None",
          Boolean(record.missingPunch),
          Boolean(record.pendingVerification),
          record.verificationStatus || "Verified",
          record.approvedWage ?? null,
          Boolean(record.correctedByAdmin),
          record.notes || "",
        ]
      );
      return "postgresql";
    }

    const attCol = mongo.getCollection<StoredAttendanceRecord>("attendance_records");
    if (attCol) {
      await attCol.updateOne(
        { employeeId: record.employeeId, date: record.date },
        { $set: record },
        { upsert: true }
      );
      return "mongodb";
    }

    const store = readLocalStore();
    const filtered = store.attendanceRecords.filter(
      (r) => !(r.employeeId === record.employeeId && r.date === record.date)
    );
    store.attendanceRecords = [record, ...filtered];
    writeLocalStore(store);
    return "local-file-fallback";
  },

  async getStatus(): Promise<{
    backend: "postgresql" | "mongodb" | "local-file-fallback";
    attendanceCount: number;
    weeklyReportsCount: number;
  }> {
    const pool = db.getPool();
    if (pool) {
      const [attRes, weekRes] = await Promise.all([
        pool.query(`SELECT COUNT(*)::int AS cnt FROM attendance_wages`),
        pool.query(`SELECT COUNT(*)::int AS cnt FROM weekly_salary_reports`),
      ]);
      return {
        backend: "postgresql",
        attendanceCount: Number(attRes.rows[0]?.cnt || 0),
        weeklyReportsCount: Number(weekRes.rows[0]?.cnt || 0),
      };
    }

    const attCol = mongo.getCollection("attendance_records");
    const weekCol = mongo.getCollection("weekly_salary_reports");
    if (attCol && weekCol) {
      const [attendanceCount, weeklyReportsCount] = await Promise.all([
        attCol.countDocuments(),
        weekCol.countDocuments(),
      ]);
      return { backend: "mongodb", attendanceCount, weeklyReportsCount };
    }
    const store = readLocalStore();
    return {
      backend: "local-file-fallback",
      attendanceCount: store.attendanceRecords.length,
      weeklyReportsCount: store.weeklyReports.length,
    };
  },
};
