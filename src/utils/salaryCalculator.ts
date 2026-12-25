import type {
  AttendanceRecord,
  AttendanceStatus,
  BiometricPunchLog,
  ShiftBreakdown,
  ShiftWageRules,
  VerificationStatus,
} from "@/types";

export const DEFAULT_SHIFT_WAGE_RULES: ShiftWageRules = {
  shift1MaxCheckIn: "09:20",
  shift1MinCheckOut: "17:30",
  shift1Pay: 420,
  shift2MaxCheckIn: "17:30",
  shift2MinCheckOut: "20:30",
  shift2Pay: 130,
};

/**
 * Employees with a single fixed shift (09:00 AM to 08:30 PM) and no second shift.
 */
export const SINGLE_SHIFT_FIXED_DAILY_WAGE: Record<string, number> = {
  VSG054: 1050, // Shankar Mama
  VSG055: 1050, // Navanithan
  VSG056: 1050, // Suthir
  VSG057: 950,  // Chottan
  VSG058: 1000, // Kamalesh
  VSG059: 950,  // Abthesh
  VSG060: 950,  // Alam Bhai
  VSG061: 1000, // Sarmesh
  VSG062: 1000, // Groutham
  VSG063: 1000, // Raj
};

export function getSingleShiftFixedWage(employeeId?: string): number | null {
  if (!employeeId) return null;
  const val = SINGLE_SHIFT_FIXED_DAILY_WAGE[employeeId.trim().toUpperCase()];
  return typeof val === "number" ? val : null;
}

export interface ShiftWageResult {
  shift1Completed: boolean;
  shift2Completed: boolean;
  shift1Pay: number;
  shift2Pay: number;
  dailyWage: number;
  shiftBreakdown: ShiftBreakdown;
  missingPunch: boolean;
  pendingVerification: boolean;
  verificationStatus: VerificationStatus;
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
 * Strict Two-Punch Salary Rules:
 * - Day Shift (₹420): Check-in <= 09:20 AM AND Check-out >= 05:30 PM and < 08:30 PM
 * - Full Day / 1.5 Shift (₹550): Check-in <= 09:20 AM AND Check-out >= 08:30 PM
 * - No third punch or separate evening shift payout.
 * - Missing punch => ₹0 with missingPunch + pendingVerification alert.
 * - Punches not satisfying the rules => ₹0 with pendingVerification = true for admin review,
 *   unless explicitly verified/approved by an authorized admin.
 */
export function calculateShiftWage(
  checkIn?: string,
  checkOut?: string,
  status: AttendanceStatus = "Present",
  rules: ShiftWageRules = DEFAULT_SHIFT_WAGE_RULES,
  options?: {
    employeeId?: string;
    verificationStatus?: VerificationStatus;
    approvedWage?: number;
  }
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
      pendingVerification: false,
      verificationStatus: "Verified",
    };
  }

  const inMins = parseTimeToMinutes(checkIn);
  const outMins = parseTimeToMinutes(checkOut);

  if (inMins === null || outMins === null || outMins <= inMins) {
    if (
      options?.verificationStatus === "Verified" &&
      options.approvedWage !== undefined
    ) {
      const approved = Math.max(0, Number(options.approvedWage) || 0);
      return {
        shift1Completed: approved >= rules.shift1Pay,
        shift2Completed: approved >= rules.shift1Pay + rules.shift2Pay,
        shift1Pay: approved >= rules.shift1Pay ? rules.shift1Pay : approved,
        shift2Pay:
          approved >= rules.shift1Pay + rules.shift2Pay ? rules.shift2Pay : 0,
        dailyWage: approved,
        shiftBreakdown:
          approved >= rules.shift1Pay + rules.shift2Pay
            ? "Both"
            : approved > 0
              ? "Shift 1"
              : "None",
        missingPunch: true,
        pendingVerification: false,
        verificationStatus: "Verified",
      };
    }

    return {
      shift1Completed: false,
      shift2Completed: false,
      shift1Pay: 0,
      shift2Pay: 0,
      dailyWage: 0,
      shiftBreakdown: "Missing Punch",
      missingPunch: true,
      pendingVerification: true,
      verificationStatus: "Pending",
    };
  }

  const s1MaxIn = parseTimeToMinutes(rules.shift1MaxCheckIn) ?? 9 * 60 + 20;
  const s1MinOut = parseTimeToMinutes(rules.shift1MinCheckOut) ?? 17 * 60 + 30;
  const s2MinOut = parseTimeToMinutes(rules.shift2MinCheckOut) ?? 20 * 60 + 30;

  // Single-shift fixed-wage rule (09:00 AM to 08:30 PM only, no two shifts) for VSG054-VSG063
  const singleShiftWage = getSingleShiftFixedWage(options?.employeeId);
  if (singleShiftWage !== null) {
    if (inMins <= s1MaxIn && outMins >= s2MinOut) {
      return {
        shift1Completed: true,
        shift2Completed: false,
        shift1Pay: singleShiftWage,
        shift2Pay: 0,
        dailyWage: singleShiftWage,
        shiftBreakdown: "Shift 1",
        missingPunch: false,
        pendingVerification: false,
        verificationStatus: "Verified",
      };
    }

    if (
      options?.verificationStatus === "Verified" &&
      options.approvedWage !== undefined
    ) {
      const approved = Math.max(0, Number(options.approvedWage) || 0);
      return {
        shift1Completed: approved > 0,
        shift2Completed: false,
        shift1Pay: approved,
        shift2Pay: 0,
        dailyWage: approved,
        shiftBreakdown: approved > 0 ? "Shift 1" : "None",
        missingPunch: false,
        pendingVerification: false,
        verificationStatus: "Verified",
      };
    }

    return {
      shift1Completed: false,
      shift2Completed: false,
      shift1Pay: 0,
      shift2Pay: 0,
      dailyWage: 0,
      shiftBreakdown: "Pending Verification",
      missingPunch: false,
      pendingVerification: true,
      verificationStatus: "Pending",
    };
  }

  const fullDayPay = rules.shift1Pay + rules.shift2Pay;

  // Full Day / 1.5 Shift: Check-in <= 09:20 AND Check-out >= 20:30
  if (inMins <= s1MaxIn && outMins >= s2MinOut) {
    return {
      shift1Completed: true,
      shift2Completed: true,
      shift1Pay: rules.shift1Pay,
      shift2Pay: rules.shift2Pay,
      dailyWage: fullDayPay,
      shiftBreakdown: "Both",
      missingPunch: false,
      pendingVerification: false,
      verificationStatus: "Verified",
    };
  }

  // Day Shift: Check-in <= 09:20 AND Check-out >= 17:30 and < 20:30
  if (inMins <= s1MaxIn && outMins >= s1MinOut && outMins < s2MinOut) {
    return {
      shift1Completed: true,
      shift2Completed: false,
      shift1Pay: rules.shift1Pay,
      shift2Pay: 0,
      dailyWage: rules.shift1Pay,
      shiftBreakdown: "Shift 1",
      missingPunch: false,
      pendingVerification: false,
      verificationStatus: "Verified",
    };
  }

  // Admin override for non-standard punches
  if (
    options?.verificationStatus === "Verified" &&
    options.approvedWage !== undefined
  ) {
    const approved = Math.max(0, Number(options.approvedWage) || 0);
    return {
      shift1Completed: approved >= rules.shift1Pay,
      shift2Completed: approved >= fullDayPay,
      shift1Pay: approved >= rules.shift1Pay ? rules.shift1Pay : approved,
      shift2Pay: approved >= fullDayPay ? rules.shift2Pay : 0,
      dailyWage: approved,
      shiftBreakdown:
        approved >= fullDayPay
          ? "Both"
          : approved > 0
            ? "Shift 1"
            : "None",
      missingPunch: false,
      pendingVerification: false,
      verificationStatus: "Verified",
    };
  }

  // Does not satisfy rules -> Pending Admin Verification
  return {
    shift1Completed: false,
    shift2Completed: false,
    shift1Pay: 0,
    shift2Pay: 0,
    dailyWage: 0,
    shiftBreakdown: "Pending Verification",
    missingPunch: false,
    pendingVerification: true,
    verificationStatus: "Pending",
  };
}

export function enrichAttendanceRecord(
  record: AttendanceRecord,
  rules: ShiftWageRules = DEFAULT_SHIFT_WAGE_RULES
): AttendanceRecord {
  // Backend/PostgreSQL-persisted records (and admin manual corrections) are authoritative.
  // Never overwrite them with stale browser localStorage shiftWageRules.
  const hasAuthoritativeBackendWage =
    record.correctedByAdmin === true ||
    (record.verificationStatus !== undefined &&
      record.dailyWage !== undefined &&
      record.shiftBreakdown !== undefined &&
      record.pendingVerification !== undefined);
  if (hasAuthoritativeBackendWage) {
    return record;
  }

  const wage = calculateShiftWage(
    record.checkIn,
    record.checkOut,
    record.status,
    rules,
    {
      employeeId: record.employeeId,
      verificationStatus: record.verificationStatus,
      approvedWage: record.approvedWage,
    }
  );
  return {
    ...record,
    ...wage,
  };
}

/**
 * Deduplicates raw biometric punch logs for a single date per employee.
 * Pairs earliest IN (first punch) and latest OUT (last punch) so repeated scans
 * never create duplicate wages and only 2 punches per day are required.
 */
export function aggregateBiometricPunchesByEmployee(
  logs: BiometricPunchLog[],
  dateISO: string
): Map<string, { checkIn: string; checkOut: string }> {
  const byEmployee = new Map<string, string[]>();

  for (const log of logs) {
    // Ignore UNKNOWN punches so they never generate check-in, check-out, or wages;
    // preserve IN, OUT, and legacy records where punchType is undefined/missing.
    if (log.punchType === "UNKNOWN") continue;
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
