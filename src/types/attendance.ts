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

export type PayrollStatus = "Draft" | "Approved";

export interface PayrollRecord {
  id: string;
  month: number; // 1-12
  year: number;
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  monthlySalary: number;
  basicSalary: number;
  workingDays: number;
  presentDays: number;
  halfDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  overtimeHours: number;
  overtimeAmount: number;
  bonus: number;
  advanceSalary: number;
  deductions: number;
  absentDeduction: number;
  grossEarned: number;
  netSalary: number;
  status: PayrollStatus;
  approvedAt?: string;
}

export interface PayrollRun {
  id: string;
  month: number;
  year: number;
  generatedAt: string;
  status: PayrollStatus;
  approvedAt?: string;
  approvedBy?: string;
  totalEmployees: number;
  totalNetSalary: number;
  records: PayrollRecord[];
}
