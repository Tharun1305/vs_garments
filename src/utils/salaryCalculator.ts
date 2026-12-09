import type {
  AttendanceRecord,
  AttendanceStatus,
  BiometricPunchLog,
  ShiftBreakdown,
  ShiftWageRules,
} from "@/types";

export const DEFAULT_SHIFT_WAGE_RULES: ShiftWageRules = {
  shift1MaxCheckIn: "09:00",
  shift1MinCheckOut: "17:30",
  shift1Pay: 420,
  shift2MaxCheckIn: "17:30",
  shift2MinCheckOut: "20:30",
  shift2Pay: 130,
};

export interface ShiftWageResult {
  shift1Completed: boolean;
  shift2Completed: boolean;
  shift1Pay: number;
  shift2Pay: number;
  dailyWage: number;
  shiftBreakdown: ShiftBreakdown;
  missingPunch: boolean;
}

/**
 * Converts HH:mm or HH:mm:ss to minutes from midnight. Returns null when invalid or empty.
 */
export function parseTimeToMinutes(time?: string): number | null {
  if (!time) return null;
  const trimmed = time.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(":");
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (
    !Number.isInteger(h) ||
    !Number.isInteger(m) ||
    h < 0 ||
    h > 23 ||
    m < 0 ||
    m > 59
  ) {
    return null;
  }
  return h * 60 + m;
}

/**
 * Calculates shift-based daily wages strictly from check-in / check-out times:
 * - Shift 1 (Day): check-in <= 09:00 AND check-out >= 17:30 => ₹420
 * - Shift 2 (Evening): check-in <= 17:30 AND check-out >= 20:30 => ₹130
 * - Both Shifts completed => ₹420 + ₹130 = ₹550
 * - Absent / leave or missing punch => ₹0 (incomplete punch raises missingPunch alert)
 */
export function calculateShiftWage(
  checkIn?: string,
  checkOut?: string,
  status: AttendanceStatus = "Present",
  rules: ShiftWageRules = DEFAULT_SHIFT_WAGE_RULES
): ShiftWageResult {
  const isWorkStatus = status === "Present" || status === "Half Day";
  if (!isWorkStatus) {
    return {
      shift1Completed: false,
      shift2Completed: false,
      shift1Pay: 0,
      shift2Pay: 0,
      dailyWage: 0,
      shiftBreakdown: "None",
      missingPunch: false,
    };
  }

  const inMins = parseTimeToMinutes(checkIn);
  const outMins = parseTimeToMinutes(checkOut);

  if (inMins === null || outMins === null || outMins <= inMins) {
    return {
      shift1Completed: false,
      shift2Completed: false,
      shift1Pay: 0,
      shift2Pay: 0,
      dailyWage: 0,
      shiftBreakdown: "Missing Punch",
      missingPunch: true,
    };
  }

  const s1MaxIn = parseTimeToMinutes(rules.shift1MaxCheckIn) ?? 9 * 60;
  const s1MinOut = parseTimeToMinutes(rules.shift1MinCheckOut) ?? 17 * 60 + 30;
  const s2MaxIn = parseTimeToMinutes(rules.shift2MaxCheckIn) ?? 17 * 60 + 30;
  const s2MinOut = parseTimeToMinutes(rules.shift2MinCheckOut) ?? 20 * 60 + 30;

  const shift1Completed = inMins <= s1MaxIn && outMins >= s1MinOut;
  const shift2Completed = inMins <= s2MaxIn && outMins >= s2MinOut;

  const shift1Pay = shift1Completed ? rules.shift1Pay : 0;
  const shift2Pay = shift2Completed ? rules.shift2Pay : 0;
  const dailyWage = shift1Pay + shift2Pay;

  let shiftBreakdown: ShiftBreakdown = "None";
  if (shift1Completed && shift2Completed) {
    shiftBreakdown = "Both";
  } else if (shift1Completed) {
    shiftBreakdown = "Shift 1";
  } else if (shift2Completed) {
    shiftBreakdown = "Shift 2";
  }

  return {
    shift1Completed,
    shift2Completed,
    shift1Pay,
    shift2Pay,
    dailyWage,
    shiftBreakdown,
    missingPunch: false,
  };
}

export function enrichAttendanceRecord(
  record: AttendanceRecord,
  rules: ShiftWageRules = DEFAULT_SHIFT_WAGE_RULES
): AttendanceRecord {
  const wage = calculateShiftWage(
    record.checkIn,
    record.checkOut,
    record.status,
    rules
  );
  return {
    ...record,
    ...wage,
  };
}

/**
 * Deduplicates raw biometric punch logs for a single date per employee.
 * Pairs earliest IN and latest OUT so repeated scans never create duplicate wages.
 */
export function aggregateBiometricPunchesByEmployee(
  logs: BiometricPunchLog[],
  dateISO: string
): Map<string, { checkIn: string; checkOut: string }> {
  const byEmployee = new Map<string, string[]>();

  for (const log of logs) {
    if (!log.punchTime.startsWith(dateISO)) continue;
    const timePart = log.punchTime.slice(11, 16);
    if (!timePart || parseTimeToMinutes(timePart) === null) continue;
    const list = byEmployee.get(log.employeeId) || [];
    list.push(timePart);
    byEmployee.set(log.employeeId, list);
  }

  const result = new Map<string, { checkIn: string; checkOut: string }>();
  for (const [empId, times] of byEmployee.entries()) {
    const sorted = Array.from(new Set(times)).sort();
    const checkIn = sorted[0] || "";
    const latest = sorted[sorted.length - 1] || "";
    const inMins = parseTimeToMinutes(checkIn);
    const outMins = parseTimeToMinutes(latest);
    // Require at least 15 mins gap between distinct IN and OUT punches; otherwise OUT is missing
    const checkOut =
      inMins !== null && outMins !== null && outMins - inMins >= 15
        ? latest
        : "";
    result.set(empId, { checkIn, checkOut });
  }

  return result;
}
