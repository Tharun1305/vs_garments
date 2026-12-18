export type AttendanceStatus =
  | "Present"
  | "Absent"
  | "Half Day"
  | "Paid Leave"
  | "Unpaid Leave";

export type AttendanceSource = "Biometric" | "Manual";

export type ShiftBreakdown =
  | "Shift 1"
  | "Shift 2"
  | "Both"
  | "Pending Verification"
  | "Missing Punch"
  | "None";

export type VerificationStatus = "Verified" | "Pending";

export interface ShiftWageRules {
  shift1MaxCheckIn: string; // e.g. "09:00"
  shift1MinCheckOut: string; // e.g. "17:30"
  shift1Pay: number; // e.g. 420
  shift2MaxCheckIn: string; // e.g. "17:30"
  shift2MinCheckOut: string; // e.g. "20:30"
  shift2Pay: number; // e.g. 130
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  checkIn: string; // HH:mm or ""
  checkOut: string; // HH:mm or ""
  workingHours: number;
  overtimeHours: number;
  status: AttendanceStatus;
  source: AttendanceSource;
  isLate?: boolean;
  lateMinutes?: number;
  notes?: string;
  shift1Completed?: boolean;
  shift2Completed?: boolean;
  shift1Pay?: number;
  shift2Pay?: number;
  dailyWage?: number;
  shiftBreakdown?: ShiftBreakdown;
  missingPunch?: boolean;
  pendingVerification?: boolean;
  verificationStatus?: VerificationStatus;
  approvedWage?: number;
  correctedByAdmin?: boolean;
  assignedShift?: "SHIFT_1" | "SHIFT_2" | "BOTH" | null;
  autoCalculatedWage?: number;
  correctionReason?: string;
  correctedBy?: string;
  correctedAt?: string;
}

export interface WeeklyDayCell {
  date: string;
  dayName: string;
  label: string;
  dailyWage: number;
  status: AttendanceStatus | "Not Marked";
  pendingVerification?: boolean;
}

export interface WeeklyEmployeeSalaryRow {
  employeeId: string;
  employeeName: string;
  employeeNameTa?: string;
  dayShiftDays: number;
  fullDayDays: number;
  absentDays: number;
  pendingDays: number;
  missingPunchDays: number;
  weeklyTotal: number;
  days: WeeklyDayCell[];
}

export interface WeeklySalaryReport {
  id: string;
  weekStart: string; // Monday YYYY-MM-DD
  weekEnd: string; // Sunday YYYY-MM-DD
  isCurrentWeek: boolean;
  totalPayable: number;
  totalDayShifts: number;
  totalFullDays: number;
  pendingVerifications: number;
  missingPunches: number;
  employees: WeeklyEmployeeSalaryRow[];
  updatedAt: string;
}
