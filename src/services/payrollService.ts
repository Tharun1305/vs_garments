import { syncMutation } from "@/services/apiClient";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { settingsService } from "@/services/settingsService";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type { Employee, PayrollRecord, PayrollRun } from "@/types";

function roundCurrency(value: number): number {
  return Math.max(0, Math.round(value));
}

export function calculateEmployeePayrollRecord(
  employee: Employee,
  month: number,
  year: number,
  existing?: Partial<
    Pick<
      PayrollRecord,
      "bonus" | "advanceSalary" | "deductions" | "status" | "approvedAt"
    >
  >
): PayrollRecord {
  const settings = settingsService.get();
  const workingDays = Math.max(1, settings.working.workingDaysPerMonth || 26);
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;

  const empAttendance = attendanceService
    .getByEmployee(employee.id)
    .filter((rec) => rec.date.startsWith(monthPrefix));

  let presentDays = 0;
  let halfDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let absentDays = 0;
  let overtimeHours = 0;

  for (const rec of empAttendance) {
    if (rec.status === "Present") presentDays += 1;
    else if (rec.status === "Half Day") halfDays += 1;
    else if (rec.status === "Paid Leave") paidLeaveDays += 1;
    else if (rec.status === "Unpaid Leave") unpaidLeaveDays += 1;
    else if (rec.status === "Absent") absentDays += 1;
    overtimeHours += rec.overtimeHours || 0;
  }

  const hasRecords = empAttendance.length > 0;
  const effectivePresent = hasRecords ? presentDays : workingDays;

  const perDaySalary = employee.monthlySalary / workingDays;
  const hourlyRate =
    perDaySalary / Math.max(1, settings.attendance.standardDailyHours || 8);

  const payableDays = effectivePresent + halfDays * 0.5 + paidLeaveDays;
  const earnedBase = Math.min(
    employee.monthlySalary,
    roundCurrency(payableDays * perDaySalary)
  );
  const absentDeduction = hasRecords
    ? roundCurrency(
        (absentDays + unpaidLeaveDays + halfDays * 0.5) * perDaySalary
      )
    : 0;

  const overtimeAmount = roundCurrency(
    overtimeHours * hourlyRate * (settings.salary.overtimeMultiplier || 1.5)
  );

  const bonus = existing?.bonus ?? settings.salary.defaultBonus ?? 0;
  const advanceSalary = existing?.advanceSalary ?? 0;

  const statutoryPct =
    (settings.salary.pfPercent || 0) + (settings.salary.esiPercent || 0);
  const statutoryDeduction = roundCurrency(
    (employee.monthlySalary * statutoryPct) / 100
  );
  const deductions = existing?.deductions ?? statutoryDeduction;

  const basicSalary = roundCurrency(
    (employee.monthlySalary * (settings.salary.basicSalaryPercent || 60)) / 100
  );

  const grossEarned = roundCurrency(earnedBase + overtimeAmount + bonus);
  const netSalary = Math.max(
    0,
    roundCurrency(grossEarned - deductions - advanceSalary)
  );

  return {
    id: `PAY-${year}-${String(month).padStart(2, "0")}-${employee.id}`,
    month,
    year,
    employeeId: employee.id,
    employeeName: employee.fullName,
    department: employee.shift || "Production",
    designation: "Staff",
    monthlySalary: employee.monthlySalary,
    basicSalary,
    workingDays,
    presentDays: effectivePresent,
    halfDays,
    paidLeaveDays,
    unpaidLeaveDays,
    absentDays,
    overtimeHours: Number(overtimeHours.toFixed(1)),
    overtimeAmount,
    bonus,
    advanceSalary,
    deductions,
    absentDeduction,
    grossEarned,
    netSalary,
    status: existing?.status ?? "Draft",
    approvedAt: existing?.approvedAt,
  };
}

export const payrollService = {
  getRuns(): PayrollRun[] {
    return storageService.get<PayrollRun[]>(STORAGE_KEYS.PAYROLL_RUNS, () => []);
  },

  getRunForPeriod(month: number, year: number): PayrollRun | undefined {
    return this.getRuns().find((r) => r.month === month && r.year === year);
  },

  generateDraft(month: number, year: number): PayrollRun {
    const employees = employeeService
      .getAll()
      .filter((e) => e.status === "Active");
    const existingRun = this.getRunForPeriod(month, year);
    const existingMap = new Map(
      (existingRun?.records || []).map((r) => [r.employeeId, r])
    );

    const records = employees.map((emp) => {
      const prev = existingMap.get(emp.id);
      return calculateEmployeePayrollRecord(emp, month, year, {
        bonus: prev?.bonus,
        advanceSalary: prev?.advanceSalary,
        deductions: prev?.deductions,
        status: "Draft",
      });
    });

    const totalNetSalary = records.reduce((sum, r) => sum + r.netSalary, 0);
    const run: PayrollRun = {
      id: `RUN-${year}-${String(month).padStart(2, "0")}`,
      month,
      year,
      generatedAt: new Date().toISOString(),
      status: "Draft",
      totalEmployees: records.length,
      totalNetSalary,
      records,
    };

    const runs = this.getRuns().filter(
      (r) => !(r.month === month && r.year === year)
    );
    storageService.set(STORAGE_KEYS.PAYROLL_RUNS, [run, ...runs]);
    syncMutation("/payroll/runs", {
      method: "POST",
      body: JSON.stringify(run),
    });
    return run;
  },

  updateRecordAdjustment(
    month: number,
    year: number,
    employeeId: string,
    patch: { bonus: number; advanceSalary: number; deductions: number }
  ): PayrollRun | null {
    const run = this.getRunForPeriod(month, year);
    if (!run || run.status === "Approved") return null;

    const updatedRecords = run.records.map((rec) => {
      if (rec.employeeId !== employeeId) return rec;
      const emp = employeeService.getById(employeeId);
      if (!emp) return rec;
      return calculateEmployeePayrollRecord(emp, month, year, {
        bonus: Math.max(0, patch.bonus),
        advanceSalary: Math.max(0, patch.advanceSalary),
        deductions: Math.max(0, patch.deductions),
        status: rec.status,
      });
    });

    const updatedRun: PayrollRun = {
      ...run,
      records: updatedRecords,
      totalNetSalary: updatedRecords.reduce((sum, r) => sum + r.netSalary, 0),
    };

    const runs = this.getRuns().map((r) =>
      r.month === month && r.year === year ? updatedRun : r
    );
    storageService.set(STORAGE_KEYS.PAYROLL_RUNS, runs);
    syncMutation("/payroll/runs", {
      method: "POST",
      body: JSON.stringify(updatedRun),
    });
    return updatedRun;
  },

  approveRun(month: number, year: number): PayrollRun | null {
    const run = this.getRunForPeriod(month, year);
    if (!run) return null;

    const settings = settingsService.get();
    const nowIso = new Date().toISOString();
    const approvedRun: PayrollRun = {
      ...run,
      status: "Approved",
      approvedAt: nowIso,
      approvedBy: settings.app.adminName || "Admin",
      records: run.records.map((r) => ({
        ...r,
        status: "Approved",
        approvedAt: nowIso,
      })),
    };

    const runs = this.getRuns().map((r) =>
      r.month === month && r.year === year ? approvedRun : r
    );
    storageService.set(STORAGE_KEYS.PAYROLL_RUNS, runs);
    syncMutation("/payroll/runs", {
      method: "POST",
      body: JSON.stringify(approvedRun),
    });
    return approvedRun;
  },

  reset(): void {
    storageService.remove(STORAGE_KEYS.PAYROLL_RUNS);
  },
};
