export type EmployeeStatus = "Active" | "Inactive";

export interface LeaveBalance {
  casual: number;
  sick: number;
  earned: number;
}

export interface Employee {
  id: string;
  rNo?: number;
  fullName: string;
  fullNameTa?: string;
  photo?: string;
  phone: string;
  address: string;
  joiningDate: string; // YYYY-MM-DD
  biometricId: string;
  monthlySalary: number;
  status: EmployeeStatus;
  shift?: string;
  leaveBalance: LeaveBalance;
  biometricPin?: string;
  deviceName?: string;
  adminDisplayName?: string;
  deviceUserRowId?: number;
  mappingStatus?: "Mapped" | "Unmapped";
  deviceStatus?: "Active" | "Inactive";
  rosterSource?: "Biometric" | "Manual";
  shiftAssignment?: "SHIFT_1" | "SHIFT_2" | "BOTH" | null;
  shift1Salary?: number | null;
  shift2Salary?: number | null;
  fullShiftSalary?: number | null;
  halfShiftSalary?: number | null;
  salaryEffectiveDate?: string | null;
  salaryConfigured?: boolean;
  attendanceOnly?: boolean;
}
