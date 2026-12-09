import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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
  ): Promise<"mongodb" | "local-file-fallback"> {
    const nowIso = new Date().toISOString();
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
  ): Promise<{ backend: "mongodb" | "local-file-fallback" }> {
    const nowIso = new Date().toISOString();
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
    backend: "mongodb" | "local-file-fallback";
    reports: StoredWeeklyReport[];
  }> {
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
  ): Promise<"mongodb" | "local-file-fallback"> {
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
    backend: "mongodb" | "local-file-fallback";
    attendanceCount: number;
    weeklyReportsCount: number;
  }> {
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
