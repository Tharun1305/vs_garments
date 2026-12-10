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
}
