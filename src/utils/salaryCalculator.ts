import type {
  AppSettings,
  AttendanceRecord,
  Employee,
  PayrollRecord,
} from "@/types";

export interface SalaryCalculationInput {
  employee: Employee;
  month: number;
  year: number;
  attendanceRecords: AttendanceRecord[];
  settings: AppSettings;
  bonusOverride?: number;
  advanceSalaryOverride?: number;
  extraDeductionsOverride?: number;
}

/**
 * Centralized salary calculation utility.
 * Calculates attendance-based earnings, overtime pay, bonuses,
 * statutory/manual deductions, and advances in INR (₹).
 */
export function calculateEmployeePayroll({
  employee,
  month,
  year,
  attendanceRecords,
  settings,
  bonusOverride,
  advanceSalaryOverride,
  extraDeductionsOverride,
}: SalaryCalculationInput): PayrollRecord {
  const workingDays = Math.max(1, settings.working.workingDaysPerMonth || 26);
  const dailyRate = employee.monthlySalary / workingDays;
  const hourlyRate =
    dailyRate / Math.max(1, settings.attendance.standardDailyHours || 8);

  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
  const empMonthRecords = attendanceRecords.filter(
    (rec) =>
      rec.employeeId === employee.id && rec.date.startsWith(monthPrefix)
  );

  let presentDays = 0;
  let halfDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let absentDays = 0;
  let overtimeHours = 0;

  if (empMonthRecords.length > 0) {
    for (const rec of empMonthRecords) {
      overtimeHours += rec.overtimeHours || 0;
      switch (rec.status) {
        case "Present":
          presentDays += 1;
          break;
        case "Half Day":
          halfDays += 1;
          break;
        case "Paid Leave":
          paidLeaveDays += 1;
          break;
        case "Unpaid Leave":
          unpaidLeaveDays += 1;
          break;
        case "Absent":
          absentDays += 1;
          break;
      }
    }
    // Scale remaining unrecorded days in the month as standard attended working days
    // if only partial daily logs exist in demo mode, ensuring realistic monthly salary preview.
    const recordedTotal =
      presentDays + halfDays + paidLeaveDays + unpaidLeaveDays + absentDays;
    if (recordedTotal < workingDays) {
      const remaining = workingDays - recordedTotal;
      presentDays += remaining;
    }
  } else {
    // Default clean month if no logs entered yet
    presentDays = workingDays;
  }

  const payableDays = Math.min(
    workingDays,
    presentDays + paidLeaveDays + halfDays * 0.5
  );
  const nonPayableDays = Math.max(0, workingDays - payableDays);
  const absentDeduction = Math.round(nonPayableDays * dailyRate);

  const overtimeHoursRounded = Math.round(overtimeHours * 10) / 10;
  const overtimeAmount = Math.round(
    overtimeHoursRounded *
      hourlyRate *
      (settings.salary.overtimeMultiplier || 1.5)
  );

  const bonus =
    bonusOverride !== undefined
      ? Math.max(0, bonusOverride)
      : settings.salary.defaultBonus || 0;
  const advanceSalary = Math.max(0, advanceSalaryOverride || 0);

  const basicSalary = Math.round(
    employee.monthlySalary * ((settings.salary.basicSalaryPercent || 60) / 100)
  );

  const statutoryDeductions = Math.round(
    basicSalary * ((settings.salary.pfPercent || 0) / 100) +
      employee.monthlySalary * ((settings.salary.esiPercent || 0) / 100)
  );

  const deductions =
    extraDeductionsOverride !== undefined
      ? Math.max(0, extraDeductionsOverride)
      : statutoryDeductions;

  const grossEarned = Math.max(
    0,
    employee.monthlySalary - absentDeduction + overtimeAmount + bonus
  );
  const netSalary = Math.max(0, grossEarned - deductions - advanceSalary);

  return {
    id: `PAY-${year}${String(month).padStart(2, "0")}-${employee.id}`,
    month,
    year,
    employeeId: employee.id,
    employeeName: employee.fullName,
    department: employee.department,
    designation: employee.designation,
    monthlySalary: employee.monthlySalary,
    basicSalary,
    workingDays,
    presentDays,
    halfDays,
    paidLeaveDays,
    unpaidLeaveDays,
    absentDays,
    overtimeHours: overtimeHoursRounded,
    overtimeAmount,
    bonus,
    advanceSalary,
    deductions,
    absentDeduction,
    grossEarned,
    netSalary,
    status: "Draft",
  };
}

export function recalculatePayrollRecord(
  record: PayrollRecord,
  updates: {
    bonus?: number;
    advanceSalary?: number;
    deductions?: number;
  }
): PayrollRecord {
  const bonus = updates.bonus !== undefined ? Math.max(0, updates.bonus) : record.bonus;
  const advanceSalary =
    updates.advanceSalary !== undefined
      ? Math.max(0, updates.advanceSalary)
      : record.advanceSalary;
  const deductions =
    updates.deductions !== undefined
      ? Math.max(0, updates.deductions)
      : record.deductions;

  const grossEarned = Math.max(
    0,
    record.monthlySalary - record.absentDeduction + record.overtimeAmount + bonus
  );
  const netSalary = Math.max(0, grossEarned - deductions - advanceSalary);

  return {
    ...record,
    bonus,
    advanceSalary,
    deductions,
    grossEarned,
    netSalary,
  };
}

