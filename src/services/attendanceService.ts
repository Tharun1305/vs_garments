import {
  generateAttendanceForDate,
  generateInitialAttendance,
  getInitialHolidays,
} from "@/data/attendance";
import { syncMutation } from "@/services/apiClient";
import { employeeService } from "@/services/employeeService";
import { settingsService } from "@/services/settingsService";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type {
  AttendanceRecord,
  AttendanceSource,
  AttendanceStatus,
  Holiday,
} from "@/types";
import {
  calculateWorkingHours,
  checkIsLate,
  getTodayISO,
} from "@/utils/dateFormatter";
import {
  calculateShiftWage,
  enrichAttendanceRecord,
  getSingleShiftFixedWage,
} from "@/utils/salaryCalculator";

const SEEDED_DATE_KEY = "vsg_hrms_attendance_seeded_date";
const SHIFT_WAGE_SEED_KEY = "vsg_hrms_shift_wage_v1";

function deduplicateByEmployeeDate(
  records: AttendanceRecord[]
): AttendanceRecord[] {
  const seen = new Set<string>();
  const unique: AttendanceRecord[] = [];
  for (const rec of records) {
    const key = `${rec.employeeId}::${rec.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(rec);
  }
  return unique;
}

export const attendanceService = {
  getAll(): AttendanceRecord[] {
    const rules = settingsService.get().salary.shiftWageRules;
    let all = storageService.get<AttendanceRecord[]>(
      STORAGE_KEYS.ATTENDANCE,
      () => generateInitialAttendance(employeeService.getAll())
    );
    const today = getTodayISO();
    let changed = false;

    try {
      // One-time refresh of initial demo records so Shift 2 (₹130), Both Shifts (₹550),
      // and Missing Punch examples appear cleanly for existing browser sessions.
      if (
        typeof localStorage !== "undefined" &&
        !localStorage.getItem(SHIFT_WAGE_SEED_KEY)
      ) {
        const freshDemo = generateInitialAttendance(employeeService.getAll());
        const demoMap = new Map(
          freshDemo.map((r) => [`${r.employeeId}::${r.date}`, r])
        );
        const existingMap = new Map(
          all.map((r) => [`${r.employeeId}::${r.date}`, r])
        );
        const upgraded: AttendanceRecord[] = [];
        for (const [key, demoRec] of demoMap.entries()) {
          const cur = existingMap.get(key);
          // Preserve records manually edited by the user
          if (cur && cur.correctedByAdmin) {
            upgraded.push(cur);
          } else {
            upgraded.push(demoRec);
          }
          existingMap.delete(key);
        }
        // Keep any custom-date records not in the 15-day demo window
        for (const extra of existingMap.values()) {
          upgraded.push(extra);
        }
        all = upgraded;
        changed = true;
        localStorage.setItem(SHIFT_WAGE_SEED_KEY, "1");
        localStorage.setItem(SEEDED_DATE_KEY, today);
      }

      const hasToday = all.some((rec) => rec.date === today);
      const lastSeeded =
        typeof localStorage !== "undefined"
          ? localStorage.getItem(SEEDED_DATE_KEY)
          : null;
      if (!hasToday && lastSeeded !== today) {
        const todayRecords = generateAttendanceForDate(
          employeeService.getAll(),
          today,
          0
        );
        all = [...todayRecords, ...all];
        changed = true;
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(SEEDED_DATE_KEY, today);
        }
      }
      if (typeof localStorage !== "undefined" && !lastSeeded) {
        localStorage.setItem(SEEDED_DATE_KEY, today);
      }
    } catch {
      // ignore non-browser storage errors
    }

    const deduped = deduplicateByEmployeeDate(all);
    if (deduped.length !== all.length) {
      changed = true;
    }

    const enriched = deduped.map((rec) => enrichAttendanceRecord(rec, rules));
    if (changed) {
      storageService.set(STORAGE_KEYS.ATTENDANCE, enriched);
    }
    return enriched;
  },

  getByDate(date: string): AttendanceRecord[] {
    return this.getAll().filter((rec) => rec.date === date);
  },

  getByEmployee(employeeId: string): AttendanceRecord[] {
    return this.getAll()
      .filter((rec) => rec.employeeId === employeeId)
      .sort((a, b) => b.date.localeCompare(a.date));
  },

  getMissingPunchRecords(date?: string): AttendanceRecord[] {
    const all = this.getAll();
    return all.filter(
      (rec) => rec.missingPunch && (!date || rec.date === date)
    );
  },

  getPendingVerificationRecords(date?: string): AttendanceRecord[] {
    return this.getAll().filter(
      (rec) =>
        rec.pendingVerification &&
        !rec.missingPunch &&
        (!date || rec.date === date)
    );
  },

  upsertRecord(input: {
    employeeId: string;
    date: string;
    status: AttendanceStatus;
    checkIn?: string;
    checkOut?: string;
    source: AttendanceSource;
    notes?: string;
    correctedByAdmin?: boolean;
    verificationStatus?: "Verified" | "Pending";
    approvedWage?: number;
  }): AttendanceRecord {
    const settings = settingsService.get();
    const isWork = input.status === "Present" || input.status === "Half Day";
    const cleanCheckIn = isWork
      ? input.checkIn !== undefined
        ? input.checkIn.trim()
        : "09:00"
      : "";
    const cleanCheckOut = isWork
      ? input.checkOut !== undefined
        ? input.checkOut.trim()
        : input.status === "Half Day"
          ? "13:30"
          : "18:00"
      : "";

    const { workingHours, overtimeHours } = calculateWorkingHours(
      cleanCheckIn,
      cleanCheckOut,
      settings.attendance.standardDailyHours
    );
    const { isLate, lateMinutes } = isWork
      ? checkIsLate(cleanCheckIn, settings.attendance.lateCutoffTime)
      : { isLate: false, lateMinutes: 0 };
    const wage = calculateShiftWage(
      cleanCheckIn,
      cleanCheckOut,
      input.status,
      settings.salary.shiftWageRules,
      {
        employeeId: input.employeeId,
        verificationStatus: input.verificationStatus,
        approvedWage: input.approvedWage,
      }
    );

    const record: AttendanceRecord = {
      id: `ATT-${input.date}-${input.employeeId}`,
      employeeId: input.employeeId,
      date: input.date,
      checkIn: cleanCheckIn,
      checkOut: cleanCheckOut,
      workingHours,
      overtimeHours,
      status: input.status,
      source: input.source,
      isLate,
      lateMinutes,
      notes: input.notes || "",
      ...wage,
      approvedWage:
        input.verificationStatus === "Verified" ? input.approvedWage : undefined,
      correctedByAdmin:
        input.correctedByAdmin ?? input.source === "Manual",
    };

    const all = this.getAll();
    const filtered = all.filter(
      (r) => !(r.employeeId === input.employeeId && r.date === input.date)
    );
    const next = [record, ...filtered];

    storageService.set(STORAGE_KEYS.ATTENDANCE, next);
    syncMutation("/attendance", {
      method: "POST",
      body: JSON.stringify(record),
    });
    return record;
  },

  verifyRecord(
    employeeId: string,
    date: string,
    approvedWage: number,
    note?: string
  ): AttendanceRecord | null {
    const existing = this.getAll().find(
      (r) => r.employeeId === employeeId && r.date === date
    );
    if (!existing) return null;
    return this.upsertRecord({
      employeeId,
      date,
      status: existing.status,
      checkIn: existing.checkIn,
      checkOut: existing.checkOut,
      source: existing.source,
      notes: note || existing.notes || "Verified by Admin",
      correctedByAdmin: true,
      verificationStatus: "Verified",
      approvedWage,
    });
  },

  markRemainingPresent(date: string): number {
    const employees = employeeService
      .getAll()
      .filter((e) => e.status === "Active");
    const settings = settingsService.get();
    const all = this.getAll();
    const existing = new Set(
      all
        .filter((record) => record.date === date)
        .map((record) => record.employeeId)
    );

    const { isLate, lateMinutes } = checkIsLate(
      "09:00",
      settings.attendance.lateCutoffTime
    );

    const added: AttendanceRecord[] = [];
    for (const emp of employees) {
      if (!existing.has(emp.id)) {
        const defaultCheckOut =
          getSingleShiftFixedWage(emp.id) !== null ? "20:30" : "18:00";
        const { workingHours, overtimeHours } = calculateWorkingHours(
          "09:00",
          defaultCheckOut,
          settings.attendance.standardDailyHours
        );
        const wage = calculateShiftWage(
          "09:00",
          defaultCheckOut,
          "Present",
          settings.salary.shiftWageRules,
          { employeeId: emp.id }
        );
        added.push({
          id: `ATT-${date}-${emp.id}`,
          employeeId: emp.id,
          date,
          checkIn: "09:00",
          checkOut: defaultCheckOut,
          workingHours,
          overtimeHours,
          status: "Present",
          source: "Manual",
          isLate,
          lateMinutes,
          notes: "Bulk marked present",
          ...wage,
          correctedByAdmin: true,
        });
      }
    }

    if (added.length > 0) {
      storageService.set(
        STORAGE_KEYS.ATTENDANCE,
        deduplicateByEmployeeDate([...added, ...all])
      );
      syncMutation("/attendance/bulk", {
        method: "POST",
        body: JSON.stringify({ records: added }),
      });
    }
    return added.length;
  },

  getHolidays(): Holiday[] {
    return storageService.get<Holiday[]>(
      STORAGE_KEYS.HOLIDAYS,
      getInitialHolidays
    );
  },

  getUpcomingHolidays(): Holiday[] {
    const today = getTodayISO();
    return this.getHolidays()
      .filter((h) => h.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
  },

  reset(): AttendanceRecord[] {
    const initial = generateInitialAttendance(employeeService.getAll());
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SEEDED_DATE_KEY, getTodayISO());
    }
    storageService.set(STORAGE_KEYS.ATTENDANCE, initial);
    storageService.set(STORAGE_KEYS.HOLIDAYS, getInitialHolidays());
    return initial;
  },
};

