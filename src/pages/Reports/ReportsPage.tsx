import React, { useMemo, useState } from "react";
import { Download, FileBarChart, Printer, Search } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import {
  AttendanceSourceBadge,
  AttendanceStatusBadge,
} from "@/components/common/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/hooks/useLanguage";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { payrollService } from "@/services/payrollService";
import { settingsService } from "@/services/settingsService";
import { cn } from "@/utils/cn";
import { exportToCSV } from "@/utils/csvExporter";
import {
  formatCurrencyINR,
  formatDateDDMMYYYY,
  getMonthName,
  getMonthOptions,
  getTodayISO,
} from "@/utils/dateFormatter";
import { calculateEmployeePayroll } from "@/utils/salaryCalculator";

type ReportType =
  | "dailyAttendance"
  | "monthlyAttendance"
  | "employeeAttendance"
  | "absentEmployees"
  | "lateArrivals"
  | "overtime"
  | "monthlyPayroll"
  | "salaryHistory";

export const ReportsPage: React.FC = () => {
  const { language, t, translateDept } = useLanguage();
  const settings = settingsService.get();

  const today = getTodayISO();
  const now = new Date();

  const [reportType, setReportType] = useState<ReportType>("dailyAttendance");
  const [dateFilter, setDateFilter] = useState(today);
  const [monthFilter, setMonthFilter] = useState(now.getMonth() + 1);
  const [yearFilter, setYearFilter] = useState(now.getFullYear());
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [employeeFilter, setEmployeeFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const employees = employeeService.getAll();
  const allAttendance = attendanceService.getAll();
  const payrollRuns = payrollService.getAllRuns();

  const empMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  const reportTabs: Array<{ id: ReportType; label: string }> = [
    { id: "dailyAttendance", label: t.reports.types.dailyAttendance },
    { id: "monthlyAttendance", label: t.reports.types.monthlyAttendance },
    { id: "employeeAttendance", label: t.reports.types.employeeAttendance },
    { id: "absentEmployees", label: t.reports.types.absentEmployees },
    { id: "lateArrivals", label: t.reports.types.lateArrivals },
    { id: "overtime", label: t.reports.types.overtime },
    { id: "monthlyPayroll", label: t.reports.types.monthlyPayroll },
    { id: "salaryHistory", label: t.reports.types.salaryHistory },
  ];

  const monthPrefix = `${yearFilter}-${String(monthFilter).padStart(2, "0")}`;

  // Filtered Attendance Datasets
  const attendanceFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allAttendance.filter((rec) => {
      const emp = empMap.get(rec.employeeId);
      if (!emp) return false;
      if (deptFilter !== "ALL" && emp.department !== deptFilter) return false;
      if (
        reportType === "employeeAttendance" &&
        employeeFilter !== "ALL" &&
        emp.id !== employeeFilter
      ) {
        return false;
      }
      if (q) {
        const matched =
          emp.fullName.toLowerCase().includes(q) ||
          emp.id.toLowerCase().includes(q);
        if (!matched) return false;
      }

      if (reportType === "dailyAttendance") return rec.date === dateFilter;
      if (reportType === "absentEmployees")
        return rec.date === dateFilter && rec.status === "Absent";
      if (reportType === "lateArrivals")
        return rec.date === dateFilter && Boolean(rec.isLate);
      if (reportType === "overtime")
        return rec.date.startsWith(monthPrefix) && rec.overtimeHours > 0;
      if (
        reportType === "monthlyAttendance" ||
        reportType === "employeeAttendance"
      ) {
        return rec.date.startsWith(monthPrefix);
      }
      return true;
    });
  }, [
    allAttendance,
    empMap,
    deptFilter,
    reportType,
    employeeFilter,
    search,
    dateFilter,
    monthPrefix,
  ]);

  // Monthly Attendance Aggregate per employee
  const monthlySummaryRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees
      .filter((e) => e.status === "Active")
      .filter((e) => deptFilter === "ALL" || e.department === deptFilter)
      .filter(
        (e) =>
          !q ||
          e.fullName.toLowerCase().includes(q) ||
          e.id.toLowerCase().includes(q)
      )
      .map((emp) => {
        const recs = allAttendance.filter(
          (r) => r.employeeId === emp.id && r.date.startsWith(monthPrefix)
        );
        return {
          employee: emp,
          present: recs.filter((r) => r.status === "Present").length,
          halfDay: recs.filter((r) => r.status === "Half Day").length,
          absent: recs.filter((r) => r.status === "Absent").length,
          leave: recs.filter(
            (r) => r.status === "Paid Leave" || r.status === "Unpaid Leave"
          ).length,
          overtime: Math.round(
            recs.reduce((s, r) => s + r.overtimeHours, 0) * 10
          ) / 10,
        };
      });
  }, [employees, deptFilter, search, allAttendance, monthPrefix]);

  // Monthly Payroll Dataset
  const monthlyPayrollRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const run = payrollRuns.find(
      (r) => r.month === monthFilter && r.year === yearFilter
    );
    const baseRecords = run
      ? run.records
      : employees
          .filter((e) => e.status === "Active")
          .map((emp) =>
            calculateEmployeePayroll({
              employee: emp,
              month: monthFilter,
              year: yearFilter,
              attendanceRecords: allAttendance,
              settings,
            })
          );

    return baseRecords.filter((rec) => {
      if (deptFilter !== "ALL" && rec.department !== deptFilter) return false;
      if (!q) return true;
      return (
        rec.employeeName.toLowerCase().includes(q) ||
        rec.employeeId.toLowerCase().includes(q)
      );
    });
  }, [
    payrollRuns,
    monthFilter,
    yearFilter,
    employees,
    allAttendance,
    settings,
    deptFilter,
    search,
  ]);

  // Salary History Dataset
  const salaryHistoryRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payrollRuns
      .filter((r) => r.status === "Approved")
      .flatMap((r) => r.records)
      .filter((rec) => {
        if (deptFilter !== "ALL" && rec.department !== deptFilter) return false;
        if (employeeFilter !== "ALL" && rec.employeeId !== employeeFilter)
          return false;
        if (!q) return true;
        return (
          rec.employeeName.toLowerCase().includes(q) ||
          rec.employeeId.toLowerCase().includes(q)
        );
      });
  }, [payrollRuns, deptFilter, employeeFilter, search]);

  const handleExportCSV = () => {
    if (reportType === "monthlyAttendance") {
      exportToCSV(
        `monthly-attendance-${monthPrefix}`,
        [
          t.employees.table.employeeId,
          t.employees.table.name,
          t.employees.table.department,
          t.attendance.summary.present,
          t.attendance.summary.halfDay,
          t.attendance.summary.absent,
          t.dashboard.onLeave,
          t.attendance.table.overtime,
        ],
        monthlySummaryRows.map((row) => [
          row.employee.id,
          row.employee.fullName,
          row.employee.department,
          row.present,
          row.halfDay,
          row.absent,
          row.leave,
          row.overtime,
        ])
      );
      return;
    }

    if (reportType === "monthlyPayroll" || reportType === "salaryHistory") {
      const rows =
        reportType === "monthlyPayroll" ? monthlyPayrollRows : salaryHistoryRows;
      exportToCSV(
        `${reportType}-${monthPrefix}`,
        [
          t.payroll.table.employeeId,
          t.payroll.table.employeeName,
          t.employees.table.department,
          t.payroll.history.monthYear,
          t.payroll.table.monthlySalary,
          t.payroll.table.presentDays,
          t.payroll.table.overtime,
          t.payroll.table.deductions,
          t.payroll.table.netSalary,
        ],
        rows.map((r) => [
          r.employeeId,
          r.employeeName,
          r.department,
          `${getMonthName(r.month, language)} ${r.year}`,
          r.monthlySalary,
          r.presentDays,
          r.overtimeAmount,
          r.deductions + r.advanceSalary + r.absentDeduction,
          r.netSalary,
        ])
      );
      return;
    }

    exportToCSV(
      `${reportType}-${dateFilter}`,
      [
        t.attendance.form.date,
        t.attendance.table.employeeId,
        t.attendance.table.employeeName,
        t.employees.table.department,
        t.attendance.table.checkIn,
        t.attendance.table.checkOut,
        t.attendance.table.workingHours,
        t.attendance.table.overtime,
        t.attendance.table.status,
        t.attendance.table.source,
      ],
      attendanceFiltered.map((rec) => {
        const emp = empMap.get(rec.employeeId);
        return [
          formatDateDDMMYYYY(rec.date),
          rec.employeeId,
          emp?.fullName || "",
          emp?.department || "",
          rec.checkIn,
          rec.checkOut,
          rec.workingHours,
          rec.overtimeHours,
          rec.status,
          rec.source,
        ];
      })
    );
  };

  const monthOptions = getMonthOptions(language);
  const yearOptions = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  const isDateMode =
    reportType === "dailyAttendance" ||
    reportType === "absentEmployees" ||
    reportType === "lateArrivals";

  const isPayrollMode =
    reportType === "monthlyPayroll" || reportType === "salaryHistory";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.reports.title}
        subtitle={t.reports.subtitle}
        actions={
          <>
            <Button variant="outline" size="lg" onClick={handleExportCSV}>
              <Download className="h-5 w-5" />
              {t.app.exportCsv}
            </Button>
            <Button size="lg" onClick={() => window.print()}>
              <Printer className="h-5 w-5" />
              {t.app.printReport}
            </Button>
          </>
        }
      />

      {/* Print Header */}
      <div className="hidden print-only border-b pb-3 mb-4">
        <h2 className="text-xl font-bold">
          {language === "ta"
            ? settings.company.nameTa
            : settings.company.name}
        </h2>
        <p className="text-sm">
          {reportTabs.find((x) => x.id === reportType)?.label} •{" "}
          {formatDateDDMMYYYY(today)}
        </p>
      </div>

      {/* Report Type Selector Pills */}
      <Card className="no-print">
        <CardContent className="p-4 space-y-4">
          <p className="text-sm font-semibold text-muted-foreground">
            {t.reports.selectReport}
          </p>
          <div className="flex flex-wrap gap-2">
            {reportTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReportType(tab.id)}
                className={cn(
                  "min-h-[42px] rounded-xl border px-4 py-2 text-sm font-semibold transition-colors",
                  reportType === tab.id
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "bg-background text-foreground hover:bg-accent"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 gap-3 pt-2 border-t md:grid-cols-12">
            {isDateMode ? (
              <div className="md:col-span-3">
                <Input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  aria-label={t.reports.filters.date}
                />
              </div>
            ) : (
              reportType !== "salaryHistory" && (
                <>
                  <div className="md:col-span-2">
                    <Select
                      value={monthFilter}
                      onChange={(e) => setMonthFilter(Number(e.target.value))}
                    >
                      {monthOptions.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="md:col-span-2">
                    <Select
                      value={yearFilter}
                      onChange={(e) => setYearFilter(Number(e.target.value))}
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </Select>
                  </div>
                </>
              )
            )}

            <div className="md:col-span-3">
              <Select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
              >
                <option value="ALL">{t.employees.allDepartments}</option>
                {settings.employee.departments.map((d) => (
                  <option key={d} value={d}>
                    {translateDept(d)}
                  </option>
                ))}
              </Select>
            </div>

            {(reportType === "employeeAttendance" ||
              reportType === "salaryHistory") && (
              <div className="md:col-span-3">
                <Select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                >
                  <option value="ALL">{t.app.all}</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.id} - {e.fullName}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div className="relative md:col-span-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.reports.filters.search}
                className="pl-9"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Report Data Tables */}
      {reportType === "monthlyAttendance" ? (
        monthlySummaryRows.length === 0 ? (
          <EmptyState icon={FileBarChart} title={t.reports.noRecords} />
        ) : (
          <Card className="overflow-hidden print-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.employees.table.employeeId}</TableHead>
                  <TableHead>{t.employees.table.name}</TableHead>
                  <TableHead>{t.employees.table.department}</TableHead>
                  <TableHead>{t.attendance.summary.present}</TableHead>
                  <TableHead>{t.attendance.summary.halfDay}</TableHead>
                  <TableHead>{t.attendance.summary.absent}</TableHead>
                  <TableHead>{t.dashboard.onLeave}</TableHead>
                  <TableHead>{t.attendance.table.overtime}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthlySummaryRows.map((row) => (
                  <TableRow key={row.employee.id}>
                    <TableCell className="font-bold text-primary">
                      {row.employee.id}
                    </TableCell>
                    <TableCell className="font-semibold">
                      {row.employee.fullName}
                    </TableCell>
                    <TableCell>
                      {translateDept(row.employee.department)}
                    </TableCell>
                    <TableCell className="font-bold text-emerald-600 dark:text-emerald-400">
                      {row.present}
                    </TableCell>
                    <TableCell>{row.halfDay}</TableCell>
                    <TableCell className="font-bold text-red-600 dark:text-red-400">
                      {row.absent}
                    </TableCell>
                    <TableCell>{row.leave}</TableCell>
                    <TableCell>
                      {row.overtime} {t.app.hrs}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )
      ) : isPayrollMode ? (
        (() => {
          const rows =
            reportType === "monthlyPayroll"
              ? monthlyPayrollRows
              : salaryHistoryRows;
          if (rows.length === 0) {
            return (
              <EmptyState icon={FileBarChart} title={t.reports.noRecords} />
            );
          }
          const totalNet = rows.reduce((s, r) => s + r.netSalary, 0);
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">
                      {t.reports.summary.totalRecords}
                    </p>
                    <p className="text-2xl font-bold">{rows.length}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">
                      {t.reports.summary.totalSalary}
                    </p>
                    <p className="text-2xl font-extrabold text-primary">
                      {formatCurrencyINR(totalNet)}
                    </p>
                  </CardContent>
                </Card>
              </div>
              <Card className="overflow-hidden print-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.payroll.table.employeeId}</TableHead>
                      <TableHead>{t.payroll.table.employeeName}</TableHead>
                      <TableHead>{t.payroll.history.monthYear}</TableHead>
                      <TableHead>{t.payroll.table.monthlySalary}</TableHead>
                      <TableHead>{t.payroll.table.presentDays}</TableHead>
                      <TableHead>{t.payroll.table.overtime}</TableHead>
                      <TableHead>{t.payroll.table.deductions}</TableHead>
                      <TableHead>{t.payroll.table.netSalary}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((rec) => (
                      <TableRow key={`${rec.id}-${rec.month}-${rec.year}`}>
                        <TableCell className="font-bold text-primary">
                          {rec.employeeId}
                        </TableCell>
                        <TableCell>
                          <p className="font-semibold">{rec.employeeName}</p>
                          <p className="text-xs text-muted-foreground">
                            {translateDept(rec.department)}
                          </p>
                        </TableCell>
                        <TableCell>
                          {getMonthName(rec.month, language)} {rec.year}
                        </TableCell>
                        <TableCell>
                          {formatCurrencyINR(rec.monthlySalary)}
                        </TableCell>
                        <TableCell>
                          {rec.presentDays} / {rec.workingDays}
                        </TableCell>
                        <TableCell>
                          {formatCurrencyINR(rec.overtimeAmount)}
                        </TableCell>
                        <TableCell>
                          {formatCurrencyINR(
                            rec.deductions +
                              rec.advanceSalary +
                              rec.absentDeduction
                          )}
                        </TableCell>
                        <TableCell className="font-bold text-primary">
                          {formatCurrencyINR(rec.netSalary)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            </div>
          );
        })()
      ) : attendanceFiltered.length === 0 ? (
        <EmptyState icon={FileBarChart} title={t.reports.noRecords} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">
                  {t.reports.summary.totalRecords}
                </p>
                <p className="text-2xl font-bold">
                  {attendanceFiltered.length}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">
                  {t.reports.summary.totalHours}
                </p>
                <p className="text-2xl font-bold">
                  {Math.round(
                    attendanceFiltered.reduce((s, r) => s + r.workingHours, 0) *
                      10
                  ) / 10}{" "}
                  {t.app.hrs}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">
                  {t.reports.summary.totalOvertime}
                </p>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {Math.round(
                    attendanceFiltered.reduce(
                      (s, r) => s + r.overtimeHours,
                      0
                    ) * 10
                  ) / 10}{" "}
                  {t.app.hrs}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card className="overflow-hidden print-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.attendance.form.date}</TableHead>
                  <TableHead>{t.attendance.table.employeeId}</TableHead>
                  <TableHead>{t.attendance.table.employeeName}</TableHead>
                  <TableHead>{t.attendance.table.checkIn}</TableHead>
                  <TableHead>{t.attendance.table.checkOut}</TableHead>
                  {reportType === "lateArrivals" && (
                    <TableHead>{t.reports.lateMinutesCol}</TableHead>
                  )}
                  <TableHead>{t.attendance.table.workingHours}</TableHead>
                  <TableHead>{t.attendance.table.overtime}</TableHead>
                  <TableHead>{t.attendance.table.status}</TableHead>
                  <TableHead>{t.attendance.table.source}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attendanceFiltered.map((rec) => {
                  const emp = empMap.get(rec.employeeId);
                  return (
                    <TableRow key={rec.id}>
                      <TableCell className="whitespace-nowrap">
                        {formatDateDDMMYYYY(rec.date)}
                      </TableCell>
                      <TableCell className="font-bold text-primary">
                        {rec.employeeId}
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold">{emp?.fullName}</p>
                        <p className="text-xs text-muted-foreground">
                          {emp ? translateDept(emp.department) : ""}
                        </p>
                      </TableCell>
                      <TableCell>{rec.checkIn || "-"}</TableCell>
                      <TableCell>{rec.checkOut || "-"}</TableCell>
                      {reportType === "lateArrivals" && (
                        <TableCell>
                          <Badge variant="warning">
                            {rec.lateMinutes || 0} {t.app.mins}
                          </Badge>
                        </TableCell>
                      )}
                      <TableCell>
                        {rec.workingHours} {t.app.hrs}
                      </TableCell>
                      <TableCell>
                        {rec.overtimeHours} {t.app.hrs}
                      </TableCell>
                      <TableCell>
                        <AttendanceStatusBadge status={rec.status} />
                      </TableCell>
                      <TableCell>
                        <AttendanceSourceBadge source={rec.source} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}
    </div>
  );
};

