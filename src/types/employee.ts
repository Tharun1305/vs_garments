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

export type LeaveType =
  | "Casual Leave"
  | "Sick Leave"
  | "Earned Leave"
  | "Emergency Leave"
  | "Unpaid Leave";

export type LeaveStatus = "Pending" | "Approved" | "Rejected";

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  leaveType: LeaveType;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  days: number;
  reason: string;
  status: LeaveStatus;
  appliedAt: string;
  reviewedAt?: string;
  reviewNote?: string;
}
