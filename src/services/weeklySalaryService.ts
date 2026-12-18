import { API_CONFIG } from "@/services/apiClient";
import { syncMutation } from "@/services/apiClient";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type {
  AttendanceRecord,
  Employee,
  WeeklyDayCell,
  WeeklyEmployeeSalaryRow,
  WeeklySalaryReport,
} from "@/types";
import {
  getMondayOfWeekISO,
  getSundayOfWeekISO,
  getTodayISO,
  getWeekDatesISO,
} from "@/utils/dateFormatter";

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function buildWeeklySalaryReport(
  weekStartMondayISO: string,
  employees: Employee[],
  allAttendance: AttendanceRecord[],
  currentWeekStartISO: string
): WeeklySalaryReport {
  const weekEnd = getSundayOfWeekISO(weekStartMondayISO);
  const weekDates = getWeekDatesISO(weekStartMondayISO);

  const byEmpDate = new Map<string, AttendanceRecord>();
  for (const r of allAttendance) {
    if (r.date >= weekStartMondayISO && r.date <= weekEnd) {
      byEmpDate.set(`${r.employeeId}::${r.date}`, r);
    }
  }

  const activeEmployees = employees.filter(
    (e) => e.status === "Active" && !e.attendanceOnly
  );
  let totalPayable = 0;
  let totalDayShifts = 0;
  let totalFullDays = 0;
  let pendingVerifications = 0;
  let missingPunches = 0;

  const rows: WeeklyEmployeeSalaryRow[] = activeEmployees.map((emp) => {
    let dayShiftDays = 0;
    let fullDayDays = 0;
    let absentDays = 0;
    let pendingDays = 0;
    let missingPunchDays = 0;
    let weeklyTotal = 0;

    const days: WeeklyDayCell[] = weekDates.map((dateISO, idx) => {
      const rec = byEmpDate.get(`${emp.id}::${dateISO}`);
      const dailyWage = rec?.dailyWage || 0;
      weeklyTotal += dailyWage;

      if (!rec) {
        return {
          date: dateISO,
          dayName: WEEKDAY_SHORT[idx],
          label: "Not Marked",
          dailyWage: 0,
          status: "Not Marked",
          pendingVerification: false,
        };
      }

      if (rec.missingPunch) {
        missingPunchDays += 1;
      } else if (rec.pendingVerification) {
        pendingDays += 1;
      } else if (rec.status === "Absent" || rec.status === "Unpaid Leave") {
        absentDays += 1;
      } else if (dailyWage >= 550 || rec.shiftBreakdown === "Both") {
        fullDayDays += 1;
      } else if (dailyWage > 0 || rec.shiftBreakdown === "Shift 1") {
        dayShiftDays += 1;
      }

      const label = rec.missingPunch
        ? "Missing Punch"
        : rec.pendingVerification
          ? "Pending Verification"
          : rec.status === "Absent"
            ? "Absent"
            : dailyWage >= 550
              ? "Full Day"
              : dailyWage > 0
                ? "Day Shift"
                : rec.status;

      return {
        date: dateISO,
        dayName: WEEKDAY_SHORT[idx],
        label,
        dailyWage,
        status: rec.status,
        pendingVerification: Boolean(rec.pendingVerification),
      };
    });

    totalPayable += weeklyTotal;
    totalDayShifts += dayShiftDays;
    totalFullDays += fullDayDays;
    pendingVerifications += pendingDays;
    missingPunches += missingPunchDays;

    return {
      employeeId: emp.id,
      employeeName: emp.fullName,
      employeeNameTa: emp.fullNameTa,
      dayShiftDays,
      fullDayDays,
      absentDays,
      pendingDays,
      missingPunchDays,
      weeklyTotal,
      days,
    };
  });

  return {
    id: `WEEK-${weekStartMondayISO}`,
    weekStart: weekStartMondayISO,
    weekEnd,
    isCurrentWeek: weekStartMondayISO === currentWeekStartISO,
    totalPayable,
    totalDayShifts,
    totalFullDays,
    pendingVerifications,
    missingPunches,
    employees: rows,
    updatedAt: new Date().toISOString(),
  };
}

export const weeklySalaryService = {
  /**
   * Computes and permanently archives all Monday–Sunday weekly salary reports.
   * Automatically creates a new ₹0 week every Monday while keeping all previous weeks intact.
   */
  syncAndGetAll(): {
    currentWeek: WeeklySalaryReport;
    previousWeeks: WeeklySalaryReport[];
    allWeeks: WeeklySalaryReport[];
    rolledOverOnMonday: boolean;
  } {
    const today = getTodayISO();
    const currentWeekStart = getMondayOfWeekISO(today);
    const employees = employeeService.getAll();
    const allAttendance = attendanceService.getAll();

    let rolledOverOnMonday = false;
    try {
      if (typeof localStorage !== "undefined") {
        const lastWeekStart = localStorage.getItem(
          STORAGE_KEYS.CURRENT_WEEK_START
        );
        if (lastWeekStart && lastWeekStart < currentWeekStart) {
          rolledOverOnMonday = true;
        }
        if (lastWeekStart !== currentWeekStart) {
          localStorage.setItem(
            STORAGE_KEYS.CURRENT_WEEK_START,
            currentWeekStart
          );
        }
      }
    } catch {
      // ignore non-browser storage errors
    }

    // Collect every Monday present in historical attendance + current Monday
    const weekStartSet = new Set<string>([currentWeekStart]);
    for (const rec of allAttendance) {
      if (rec.date) {
        weekStartSet.add(getMondayOfWeekISO(rec.date));
      }
    }

    const storedReports = storageService.get<WeeklySalaryReport[]>(
      STORAGE_KEYS.WEEKLY_REPORTS,
      () => []
    );
    for (const rep of storedReports) {
      if (rep.weekStart) weekStartSet.add(rep.weekStart);
    }

    const sortedWeekStarts = Array.from(weekStartSet).sort((a, b) =>
      b.localeCompare(a)
    );

    const allWeeks = sortedWeekStarts.map((ws) =>
      buildWeeklySalaryReport(ws, employees, allAttendance, currentWeekStart)
    );

    storageService.set(STORAGE_KEYS.WEEKLY_REPORTS, allWeeks);
    if (allWeeks[0]) {
      syncMutation("/attendance/weekly-reports", {
        method: "POST",
        body: JSON.stringify(allWeeks[0]),
      });
    }

    const currentWeek =
      allWeeks.find((w) => w.weekStart === currentWeekStart) || allWeeks[0];
    const previousWeeks = allWeeks.filter(
      (w) => w.weekStart !== currentWeekStart
    );

    return {
      currentWeek,
      previousWeeks,
      allWeeks,
      rolledOverOnMonday,
    };
  },

  async persistToBackend(
    attendanceRecords: AttendanceRecord[],
    weeklyReports: WeeklySalaryReport[]
  ): Promise<boolean> {
    try {
      const res = await fetch(`${API_CONFIG.esslGatewayUrl}/sync-state`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceRecords: attendanceRecords.slice(0, 1000),
          weeklyReports,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },
};
