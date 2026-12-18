export interface ShiftWageRules {
  shift1MaxCheckIn: string;
  shift1MinCheckOut: string;
  shift1Pay: number;
  shift2MaxCheckIn: string;
  shift2MinCheckOut: string;
  shift2Pay: number;
}

export const DEFAULT_SHIFT_WAGE_RULES: ShiftWageRules = {
  shift1MaxCheckIn: "09:00",
  shift1MinCheckOut: "17:30",
  shift1Pay: 420,
  shift2MaxCheckIn: "17:30",
  shift2MinCheckOut: "20:30",
  shift2Pay: 130,
};

export const SINGLE_SHIFT_FIXED_DAILY_WAGE: Record<string, number> = {
  VSG054: 1050,
  VSG055: 1050,
  VSG056: 1050,
  VSG057: 950,
  VSG058: 1000,
  VSG059: 950,
  VSG060: 950,
  VSG061: 1000,
  VSG062: 1000,
  VSG063: 1000,
};

export function getSingleShiftFixedWage(employeeId?: string): number | null {
  if (!employeeId) return null;
  const val = SINGLE_SHIFT_FIXED_DAILY_WAGE[employeeId.trim().toUpperCase()];
  return typeof val === "number" ? val : null;
}

export interface WageCalculationOutput {
  shift1Completed: boolean;
  shift2Completed: boolean;
  shift1Pay: number;
  shift2Pay: number;
  dailyWage: number;
  shiftBreakdown:
    | "Shift 1"
    | "Shift 2"
    | "Both"
    | "Pending Verification"
    | "Missing Punch"
    | "None";
  missingPunch: boolean;
  pendingVerification: boolean;
  verificationStatus: "Verified" | "Pending";
}

export interface RawPunchInput {
  employeeId: string;
  workDate: string; // YYYY-MM-DD
  time: string; // HH:mm
  second?: number;
  punchType?: "IN" | "OUT" | "UNKNOWN";
  verifyMode?: string;
  inOutState?: number;
}

export interface DailyEmployeeWageRow extends WageCalculationOutput {
  employeeId: string;
  workDate: string;
  checkIn: string;
  checkOut: string;
}

export function parseTimeToMinutes(time?: string): number | null {
  if (!time) return null;
  const parts = time.trim().split(":");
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
 * - Day Shift (₹420): Check-in <= 09:00 AM AND Check-out >= 17:30 and < 20:30
 * - Full Day (₹550): Check-in <= 09:00 AM AND Check-out >= 20:30
 * - Non-qualifying work punches -> Pending Verification (₹0 until admin review)
 */
export function calculateShiftWage(
  checkIn?: string,
  checkOut?: string,
  status = "Present",
  rules: ShiftWageRules = DEFAULT_SHIFT_WAGE_RULES,
  options?: {
    employeeId?: string;
    verificationStatus?: "Verified" | "Pending";
    approvedWage?: number;
  }
): WageCalculationOutput {
  if (status !== "Present" && status !== "Half Day") {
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

  const s1MaxIn = parseTimeToMinutes(rules.shift1MaxCheckIn) ?? 9 * 60;
  const s1MinOut = parseTimeToMinutes(rules.shift1MinCheckOut) ?? 17 * 60 + 30;
  const s2MinOut = parseTimeToMinutes(rules.shift2MinCheckOut) ?? 20 * 60 + 30;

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

/**
 * Deduplicates raw punches by (employeeId, workDate) to guarantee one wage calculation per day.
 */
export function calculateDailyWagesFromPunches(
  punches: RawPunchInput[],
  rules: ShiftWageRules = DEFAULT_SHIFT_WAGE_RULES
): DailyEmployeeWageRow[] {
  const grouped = new Map<string, string[]>();

  for (const p of punches) {
    // UNKNOWN punches are preserved in logs but never generate check-in/check-out/wages
    if (p.punchType === "UNKNOWN") continue;
    if (parseTimeToMinutes(p.time) === null) continue;
    const key = `${p.employeeId}::${p.workDate}`;
    const list = grouped.get(key) || [];
    list.push(p.time.slice(0, 5));
    grouped.set(key, list);
  }

  const rows: DailyEmployeeWageRow[] = [];
  for (const [key, times] of grouped.entries()) {
    const [employeeId, workDate] = key.split("::");
    const sorted = Array.from(new Set(times)).sort();
    const checkIn = sorted[0] || "";
    const latest = sorted[sorted.length - 1] || "";
    const inMins = parseTimeToMinutes(checkIn);
    const outMins = parseTimeToMinutes(latest);
    const checkOut =
      inMins !== null && outMins !== null && outMins - inMins >= 15
        ? latest
        : "";
    const wage = calculateShiftWage(checkIn, checkOut, "Present", rules, {
      employeeId,
    });
    rows.push({
      employeeId,
      workDate,
      checkIn,
      checkOut,
      ...wage,
    });
  }

  return rows;
}
