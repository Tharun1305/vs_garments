import type { AppSettings, Employee, PayrollRun } from "@/types";
import { calculateEmployeePayroll } from "@/utils/salaryCalculator";

export function generateInitialPayrollHistory(
  employees: Employee[],
  settings: AppSettings
): PayrollRun[] {
  const now = new Date();
  const runs: PayrollRun[] = [];
  const activeStaff = employees.filter((e) => e.status === "Active");

  // Create 2 historical approved payroll runs (previous 2 months)
  for (let back = 2; back >= 1; back--) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const month = d.getMonth() + 1;
    const year = d.getFullYear();

    const records = activeStaff.map((emp, idx) => {
      const rec = calculateEmployeePayroll({
        employee: emp,
        month,
        year,
        attendanceRecords: [],
        settings,
        bonusOverride: idx % 5 === 0 ? 500 : settings.salary.defaultBonus,
        advanceSalaryOverride: idx % 9 === 0 ? 1000 : 0,
      });
      return {
        ...rec,
        status: "Approved" as const,
        approvedAt: new Date(year, month - 1, 28, 17, 30).toISOString(),
      };
    });

    const totalNetSalary = records.reduce((sum, r) => sum + r.netSalary, 0);

    runs.push({
      id: `RUN-${year}-${String(month).padStart(2, "0")}`,
      month,
      year,
      generatedAt: new Date(year, month - 1, 27, 15, 0).toISOString(),
      status: "Approved",
      approvedAt: new Date(year, month - 1, 28, 17, 30).toISOString(),
      approvedBy: settings.app.adminName,
      totalEmployees: records.length,
      totalNetSalary,
      records,
    });
  }

  return runs;
}

