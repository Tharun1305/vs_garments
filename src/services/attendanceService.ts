import {
  generateAttendanceForDate,
  generateInitialAttendance,
  getInitialHolidays,
} from "@/data/attendance";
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

const SEEDED_DATE_KEY = "vsg_hrms_attendance_seeded_date";

export const attendanceService = {
  getAll(): AttendanceRecord[] {
    const all = storageService.get<AttendanceRecord[]>(
      STORAGE_KEYS.ATTENDANCE,
      () => generateInitialAttendance(employeeService.getAll())
    );
    const today = getTodayISO();
    try {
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
        const merged = [...todayRecords, ...all];
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(SEEDED_DATE_KEY, today);
        }
        storageService.set(STORAGE_KEYS.ATTENDANCE, merged);
        return merged;
      }
      if (typeof localStorage !== "undefined" && !lastSeeded) {
        localStorage.setItem(SEEDED_DATE_KEY, today);
      }
    } catch {
      // ignore non-browser storage errors
    }
    return all;
  },

  getByDate(date: string): AttendanceRecord[] {
    return this.getAll().filter((rec) => rec.date === date);
  },

  getByEmployee(employeeId: string): AttendanceRecord[] {
    return this.getAll()
      .filter((rec) => rec.employeeId === employeeId)
      .sort((a, b) => b.date.localeCompare(a.date));
  },

  upsertRecord(input: {
    employeeId: string;
    date: string;
    status: AttendanceStatus;
    checkIn?: string;
    checkOut?: string;
    source: AttendanceSource;
    notes?: string;
  }): AttendanceRecord {
    const settings = settingsService.get();
    const cleanCheckIn =
      input.status === "Present" || input.status === "Half Day"
        ? input.checkIn || "09:00"
        : "";
    const cleanCheckOut =
      input.status === "Present" || input.status === "Half Day"
        ? input.checkOut || (input.status === "Half Day" ? "13:30" : "18:00")
        : "";

    const { workingHours, overtimeHours } = calculateWorkingHours(
      cleanCheckIn,
      cleanCheckOut,
      settings.attendance.standardDailyHours
    );
    const { isLate, lateMinutes } =
      input.status === "Present" || input.status === "Half Day"
        ? checkIsLate(cleanCheckIn, settings.attendance.lateCutoffTime)
        : { isLate: false, lateMinutes: 0 };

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
    };

    const all = this.getAll();
    const existingIndex = all.findIndex(
      (r) => r.employeeId === input.employeeId && r.date === input.date
    );

    const next = [...all];
    if (existingIndex >= 0) {
      next[existingIndex] = record;
    } else {
      next.unshift(record);
    }

    storageService.set(STORAGE_KEYS.ATTENDANCE, next);
    return record;
  },

  markRemainingPresent(date: string): number {
    const employees = employeeService
      .getAll()
      .filter((e) => e.status === "Active");
    const settings = settingsService.get();
    const all = this.getAll();
    const existing = new Set(
      all.filter((record) => record.date === date).map((record) => record.employeeId)
    );

    const { workingHours, overtimeHours } = calculateWorkingHours(
      "09:00",
      "18:00",
      settings.attendance.standardDailyHours
    );
    const { isLate, lateMinutes } = checkIsLate(
      "09:00",
      settings.attendance.lateCutoffTime
    );

    const added: AttendanceRecord[] = [];
    for (const emp of employees) {
      if (!existing.has(emp.id)) {
        added.push({
          id: `ATT-${date}-${emp.id}`,
          employeeId: emp.id,
          date,
          checkIn: "09:00",
          checkOut: "18:00",
          workingHours,
          overtimeHours,
          status: "Present",
          source: "Manual",
          isLate,
          lateMinutes,
          notes: "Bulk marked present",
        });
      }
    }

    if (added.length > 0) {
      storageService.set(STORAGE_KEYS.ATTENDANCE, [...added, ...all]);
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

