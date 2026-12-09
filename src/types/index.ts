export type Language = "en" | "ta";
export type Theme = "light" | "dark";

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
  | "Missing Punch"
  | "None";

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
  correctedByAdmin?: boolean;
}

export type BiometricDeviceStatus =
  | "Connected"
  | "Disconnected"
  | "Syncing"
  | "Error";

export interface BiometricDevice {
  id: string;
  deviceId: string;
  name: string;
  model: string;
  ipAddress: string;
  location: string;
  status: BiometricDeviceStatus;
  lastSync: string; // ISO string
  totalPunchRecords: number;
}

export interface BiometricPunchLog {
  id: string;
  deviceId: string;
  deviceName: string;
  biometricId: string;
  employeeId: string;
  employeeName: string;
  punchTime: string; // YYYY-MM-DD HH:mm:ss
  punchType: "IN" | "OUT";
  verifyMode: "Fingerprint" | "Face" | "Card";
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

export interface Holiday {
  id: string;
  name: string;
  nameTa: string;
  date: string; // YYYY-MM-DD
  type: "Public" | "Company";
}

export interface ShiftConfig {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
}

export interface AppSettings {
  company: {
    name: string;
    nameTa: string;
    logo: string;
    address: string;
    phone: string;
  };
  working: {
    startTime: string;
    endTime: string;
    workingDaysPerMonth: number;
    weeklyHolidays: string[];
    shifts: ShiftConfig[];
  };
  attendance: {
    graceMinutes: number;
    lateCutoffTime: string;
    halfDayHours: number;
    minOvertimeMinutes: number;
    standardDailyHours: number;
  };
  salary: {
    basicSalaryPercent: number;
    overtimeMultiplier: number;
    defaultBonus: number;
    pfPercent: number;
    esiPercent: number;
    shiftWageRules: ShiftWageRules;
  };
  app: {
    adminName: string;
    adminRole: string;
    adminEmail: string;
    adminPhone: string;
  };
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: "success" | "error" | "info" | "warning";
}

export type InvoiceKind = "GST" | "CASH";
export type InvoicePaymentStatus = "Pending" | "Paid" | "Partial" | "Cancelled";

export interface InvoiceParty {
  id: string;
  name: string;
  gstin: string;
  address: string;
  phone: string;
  state: string;
}

export interface InvoiceCatalogItem {
  id: string;
  description: string;
  hsnCode: string;
  uom: string;
  defaultRate: number;
  groupName: string;
}

export interface GstInvoiceLineItem {
  id: string;
  description: string;
  hsnCode: string;
  qty: number;
  uom: string;
  rate: number;
  amount: number;
}

export interface GstInvoiceTaxLine {
  id: string;
  taxName: string;
  taxPercent: number;
  value: number;
}

export interface GstInvoice {
  id: string;
  invoiceKind: InvoiceKind;
  invoiceNo: string;
  invoiceDate: string; // YYYY-MM-DD
  invoiceTime: string; // e.g. 12:21:51 PM
  partyId: string;
  partyName: string;
  deliveryToId: string;
  deliveryToName: string;
  orderNo: string;
  noOfCarton: string;
  headerHsnCode: string;
  vehicleNo: string;
  ewayNo: string;
  transportName: string;
  groupName: string;
  items: GstInvoiceLineItem[];
  taxes: GstInvoiceTaxLine[];
  totalQty: number;
  totalRolls: string;
  totalAmount: number;
  gstAmount: number;
  otherChargesSign: "+" | "-";
  otherCharges: number;
  tcsPercent: number;
  tcsAmount: number;
  roundOff: number;
  netAmount: number;
  notes?: string;
  status: InvoicePaymentStatus;
  createdAt: string;
  updatedAt: string;
}


