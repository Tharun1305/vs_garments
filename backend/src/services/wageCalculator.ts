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

export interface WageCalculationOutput {
  shift1Completed: boolean;
  shift2Completed: boolean;
  shift1Pay: number;
  shift2Pay: number;
  dailyWage: number;
  shiftBreakdown: "Shift 1" | "Shift 2" | "Both" | "Missing Punch" | "None";
  missingPunch: boolean;
}

export interface RawPunchInput {
  employeeId: string;
  workDate: string; // YYYY-MM-DD
  time: string; // HH:mm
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

export function calculateShiftWage(
  checkIn?: string,
  checkOut?: string,
  status = "Present",
  rules: ShiftWageRules = DEFAULT_SHIFT_WAGE_RULES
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

  let shiftBreakdown: WageCalculationOutput["shiftBreakdown"] = "None";
  if (shift1Completed && shift2Completed) shiftBreakdown = "Both";
  else if (shift1Completed) shiftBreakdown = "Shift 1";
  else if (shift2Completed) shiftBreakdown = "Shift 2";

  return {
    shift1Completed,
    shift2Completed,
    shift1Pay,
    shift2Pay,
    dailyWage: shift1Pay + shift2Pay,
    shiftBreakdown,
    missingPunch: false,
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
    const wage = calculateShiftWage(checkIn, checkOut, "Present", rules);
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
