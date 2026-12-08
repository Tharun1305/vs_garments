import { generateInitialPayrollHistory } from "@/data/payroll";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { settingsService } from "@/services/settingsService";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type { PayrollRecord, PayrollRun } from "@/types";
import {
  calculateEmployeePayroll,
  recalculatePayrollRecord,
} from "@/utils/salaryCalculator";

export const payrollService = {
  getAllRuns(): PayrollRun[] {
    return storageService
      .get<PayrollRun[]>(STORAGE_KEYS.PAYROLL_RUNS, () =>
        generateInitialPayrollHistory(
          employeeService.getAll(),
          settingsService.get()
        )
      )
      .sort((a, b) => {
        if (a.year !== b.year) return b.year - a.year;
        return b.month - a.month;
      });
  },

  getRunByMonthYear(month: number, year: number): PayrollRun | undefined {
    return this.getAllRuns().find((r) => r.month === month && r.year === year);
  },

  /**
   * Generates or recalculates a Draft payroll run for a given month/year.
   * NEVER auto-approves; status is always 'Draft' until explicit manual approval.
   */
  generateForMonth(month: number, year: number): PayrollRun {
    const existing = this.getRunByMonthYear(month, year);
    if (existing && existing.status === "Approved") {
      return existing;
    }

    const employees = employeeService
      .getAll()
      .filter((e) => e.status === "Active");
    const attendance = attendanceService.getAll();
    const settings = settingsService.get();

    const prevMap = new Map<string, PayrollRecord>();
    if (existing) {
      existing.records.forEach((r) => prevMap.set(r.employeeId, r));
    }

    const records: PayrollRecord[] = employees.map((emp) => {
      const prev = prevMap.get(emp.id);
      return calculateEmployeePayroll({
        employee: emp,
        month,
        year,
        attendanceRecords: attendance,
        settings,
        bonusOverride: prev ? prev.bonus : undefined,
        advanceSalaryOverride: prev ? prev.advanceSalary : undefined,
        extraDeductionsOverride: prev ? prev.deductions : undefined,
      });
    });

    const totalNetSalary = records.reduce((s, r) => s + r.netSalary, 0);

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

    const all = this.getAllRuns().filter(
      (r) => !(r.month === month && r.year === year)
    );
    storageService.set(STORAGE_KEYS.PAYROLL_RUNS, [run, ...all]);
    return run;
  },

  updateRecordAdjustment(
    month: number,
    year: number,
    employeeId: string,
    updates: { bonus?: number; advanceSalary?: number; deductions?: number }
  ): PayrollRun {
    const all = this.getAllRuns();
    const target = all.find((r) => r.month === month && r.year === year);
    if (!target) throw new Error("PAYROLL_NOT_FOUND");
    if (target.status === "Approved") {
      throw new Error("PAYROLL_ALREADY_APPROVED");
    }

    const nextRecords = target.records.map((rec) =>
      rec.employeeId === employeeId
        ? recalculatePayrollRecord(rec, updates)
        : rec
    );
    const updatedRun: PayrollRun = {
      ...target,
      records: nextRecords,
      totalNetSalary: nextRecords.reduce((s, r) => s + r.netSalary, 0),
    };

    const nextRuns = all.map((r) =>
      r.id === updatedRun.id ? updatedRun : r
    );
    storageService.set(STORAGE_KEYS.PAYROLL_RUNS, nextRuns);
    return updatedRun;
  },

  /**
   * Explicitly requires manual confirmation from the UI before marking Approved.
   */
  approveRun(month: number, year: number, approvedBy: string): PayrollRun {
    const all = this.getAllRuns();
    const target = all.find((r) => r.month === month && r.year === year);
    if (!target) throw new Error("PAYROLL_NOT_FOUND");

    const now = new Date().toISOString();
    const approvedRun: PayrollRun = {
      ...target,
      status: "Approved",
      approvedAt: now,
      approvedBy,
      records: target.records.map((r) => ({
        ...r,
        status: "Approved",
        approvedAt: now,
      })),
    };

    const nextRuns = all.map((r) =>
      r.id === approvedRun.id ? approvedRun : r
    );
    storageService.set(STORAGE_KEYS.PAYROLL_RUNS, nextRuns);
    return approvedRun;
  },

  getEmployeeSalaryHistory(employeeId: string): PayrollRecord[] {
    const runs = this.getAllRuns();
    const list: PayrollRecord[] = [];
    for (const run of runs) {
      const rec = run.records.find((r) => r.employeeId === employeeId);
      if (rec) list.push(rec);
    }
    return list;
  },

  reset(): void {
    const initial = generateInitialPayrollHistory(
      employeeService.getAll(),
      settingsService.get()
    );
    storageService.set(STORAGE_KEYS.PAYROLL_RUNS, initial);
  },
};

