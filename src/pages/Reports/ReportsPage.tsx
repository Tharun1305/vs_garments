import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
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
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { settingsService } from "@/services/settingsService";
import { cn } from "@/utils/cn";
import { exportToCSV } from "@/utils/csvExporter";
import {
  formatDateDDMMYYYY,
  getMonthOptions,
  getTodayISO,
} from "@/utils/dateFormatter";
import { matchesNameSearch } from "@/utils/tamilNames";

const REPORTS_BATCH_SIZE = 25;

type ReportType =
  | "dailyAttendance"
  | "monthlyAttendance"
  | "employeeAttendance"
  | "absentEmployees"
  | "lateArrivals"
  | "overtime";

export const ReportsPage: React.FC = () => {
  const { language, t, translateDept, translateName } = useLanguage();
  const isDesktop = useMediaQuery("(min-width: 1280px)");
  const settings = useMemo(() => settingsService.get(), []);

  const today = getTodayISO();
  const now = new Date();

  const [reportType, setReportType] = useState<ReportType>("dailyAttendance");
  const [dateFilter, setDateFilter] = useState(today);
  const [monthFilter, setMonthFilter] = useState(now.getMonth() + 1);
  const [yearFilter, setYearFilter] = useState(now.getFullYear());
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [employeeFilter, setEmployeeFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [visibleLimit, setVisibleLimit] = useState(REPORTS_BATCH_SIZE);

  const employees = useMemo(() => employeeService.getAll(), []);
  const allAttendance = useMemo(() => attendanceService.getAll(), []);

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
  ];

  const monthPrefix = `${yearFilter}-${String(monthFilter).padStart(2, "0")}`;

  const attendanceFiltered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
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
          matchesNameSearch(emp.fullName, q, emp.fullNameTa) ||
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
    deferredSearch,
    dateFilter,
    monthPrefix,
  ]);

  const monthlySummaryRows = useMemo(() => {
    if (reportType !== "monthlyAttendance") return [];
    const q = deferredSearch.trim().toLowerCase();
    const byEmp = new Map<
      string,
      { present: number; halfDay: number; absent: number; overtime: number }
    >();
    for (const r of allAttendance) {
      if (!r.date.startsWith(monthPrefix)) continue;
      let stats = byEmp.get(r.employeeId);
      if (!stats) {
        stats = { present: 0, halfDay: 0, absent: 0, overtime: 0 };
        byEmp.set(r.employeeId, stats);
      }
      if (r.status === "Present") stats.present += 1;
      else if (r.status === "Half Day") stats.halfDay += 1;
      else if (r.status === "Absent") stats.absent += 1;
      stats.overtime += r.overtimeHours;
    }

    return employees
      .filter((e) => e.status === "Active")
      .filter((e) => deptFilter === "ALL" || e.department === deptFilter)
      .filter(
        (e) =>
          !q ||
          matchesNameSearch(e.fullName, q, e.fullNameTa) ||
          e.id.toLowerCase().includes(q)
      )
      .map((emp) => {
        const stats = byEmp.get(emp.id) || {
          present: 0,
          halfDay: 0,
          absent: 0,
          overtime: 0,
        };
        return {
          employee: emp,
          present: stats.present,
          halfDay: stats.halfDay,
          absent: stats.absent,
          overtime: Math.round(stats.overtime * 10) / 10,
        };
      });
  }, [
    reportType,
    employees,
    deptFilter,
    deferredSearch,
    allAttendance,
    monthPrefix,
  ]);

  useEffect(() => {
    setVisibleLimit(REPORTS_BATCH_SIZE);
  }, [
    reportType,
    dateFilter,
    monthPrefix,
    deptFilter,
    employeeFilter,
    deferredSearch,
  ]);

  const visibleMonthlyRows = useMemo(
    () => monthlySummaryRows.slice(0, visibleLimit),
    [monthlySummaryRows, visibleLimit]
  );

  const visibleAttendanceRows = useMemo(
    () => attendanceFiltered.slice(0, visibleLimit),
    [attendanceFiltered, visibleLimit]
  );

  const { totalWorkingHours, totalOvertimeHours } = useMemo(() => {
    let wh = 0;
    let ot = 0;
    for (const r of attendanceFiltered) {
      wh += r.workingHours;
      ot += r.overtimeHours;
    }
    return {
      totalWorkingHours: Math.round(wh * 10) / 10,
      totalOvertimeHours: Math.round(ot * 10) / 10,
    };
  }, [attendanceFiltered]);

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
          t.attendance.table.overtime,
        ],
        monthlySummaryRows.map((row) => [
          row.employee.id,
          translateName(row.employee.fullName, row.employee.fullNameTa),
          row.employee.department,
          row.present,
          row.halfDay,
          row.absent,
          row.overtime,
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
          emp ? translateName(emp.fullName, emp.fullNameTa) : "",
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
  const yearOptions = [
    now.getFullYear() - 1,
    now.getFullYear(),
    now.getFullYear() + 1,
  ];

  const isDateMode =
    reportType === "dailyAttendance" ||
    reportType === "absentEmployees" ||
    reportType === "lateArrivals";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.reports.title}
        actions={
          <div className="flex w-full sm:w-auto flex-wrap gap-2">
            <Button variant="outline" size="lg" onClick={handleExportCSV} className="flex-1 sm:flex-none px-3 sm:px-6 text-sm sm:text-base">
              <Download className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
              {t.app.exportCsv}
            </Button>
            <Button size="lg" onClick={() => window.print()} className="flex-1 sm:flex-none px-3 sm:px-6 text-sm sm:text-base">
              <Printer className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
              {t.app.printReport}
            </Button>
          </div>
        }
      />

      <div className="hidden print-only border-b pb-3 mb-4">
        <h2 className="text-xl font-bold">
          {language === "ta" ? settings.company.nameTa : settings.company.name}
        </h2>
        <p className="text-sm">
          {reportTabs.find((x) => x.id === reportType)?.label} •{" "}
          {formatDateDDMMYYYY(today)}
        </p>
      </div>

      <Card className="no-print">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <p className="text-xs sm:text-sm font-semibold text-muted-foreground">
            {t.reports.selectReport}
          </p>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
            {reportTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReportType(tab.id)}
                className={cn(
                  "min-h-[38px] min-w-0 break-words rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm sm:px-3.5 font-medium leading-snug text-center transition-colors",
                  reportType === tab.id
                    ? "border-[#3478F6] bg-[#3478F6] text-white"
                    : "border-border bg-background text-foreground hover:bg-accent"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 pt-2 border-t sm:grid-cols-2 lg:grid-cols-12">
            {isDateMode ? (
              <div className="lg:col-span-3">
                <Input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  aria-label={t.reports.filters.date}
                />
              </div>
            ) : (
              <>
                <div className="lg:col-span-2">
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
                <div className="lg:col-span-2">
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
            )}

            <div className="lg:col-span-3">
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

            {reportType === "employeeAttendance" && (
              <div className="lg:col-span-3">
                <Select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                >
                  <option value="ALL">{t.app.all}</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.id} - {translateName(e.fullName, e.fullNameTa)}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div
              className={cn(
                "relative",
                reportType === "employeeAttendance"
                  ? "sm:col-span-2 lg:col-span-2"
                  : isDateMode
                    ? "lg:col-span-6"
                    : "lg:col-span-5"
              )}
            >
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

      {reportType === "monthlyAttendance" ? (
        monthlySummaryRows.length === 0 ? (
          <EmptyState icon={FileBarChart} title={t.reports.noRecords} />
        ) : (
          <>
            {isDesktop ? (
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
                      <TableHead>{t.attendance.table.overtime}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleMonthlyRows.map((row) => (
                      <TableRow key={row.employee.id}>
                        <TableCell className="font-bold text-primary">
                          {row.employee.id}
                        </TableCell>
                        <TableCell className="font-semibold">
                          {translateName(row.employee.fullName, row.employee.fullNameTa)}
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
                        <TableCell>
                          {row.overtime} {t.app.hrs}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            ) : (
              /* Mobile & Tablet Monthly Summary Cards */
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleMonthlyRows.map((row) => (
                  <Card key={row.employee.id} className="cv-card">
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-[160px] flex-1">
                          <p className="break-words text-sm font-bold text-foreground">
                            {translateName(row.employee.fullName, row.employee.fullNameTa)}
                          </p>
                          <p className="break-words text-xs text-muted-foreground">
                            {row.employee.id} • {translateDept(row.employee.department)}
                          </p>
                        </div>
                        <Badge variant="outline">
                          {t.attendance.table.overtime}: {row.overtime} {t.app.hrs}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2.5 text-center text-xs">
                        <div>
                          <p className="text-muted-foreground">
                            {t.attendance.summary.present}
                          </p>
                          <p className="mt-0.5 text-base font-bold text-emerald-600 dark:text-emerald-400">
                            {row.present}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">
                            {t.attendance.summary.halfDay}
                          </p>
                          <p className="mt-0.5 text-base font-bold">{row.halfDay}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">
                            {t.attendance.summary.absent}
                          </p>
                          <p className="mt-0.5 text-base font-bold text-red-600 dark:text-red-400">
                            {row.absent}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {visibleMonthlyRows.length < monthlySummaryRows.length && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs sm:text-sm no-print">
                <span className="text-muted-foreground">
                  {visibleMonthlyRows.length} / {monthlySummaryRows.length}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setVisibleLimit((n) => n + REPORTS_BATCH_SIZE)
                    }
                  >
                    +
                    {Math.min(
                      REPORTS_BATCH_SIZE,
                      monthlySummaryRows.length - visibleMonthlyRows.length
                    )}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setVisibleLimit(monthlySummaryRows.length)}
                  >
                    {t.employees.showAll}
                  </Button>
                </div>
              </div>
            )}
          </>
        )
      ) : attendanceFiltered.length === 0 ? (
        <EmptyState icon={FileBarChart} title={t.reports.noRecords} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
            <Card className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2 p-3.5 sm:block sm:p-5">
                <p className="min-w-0 break-words text-xs text-muted-foreground">
                  {t.reports.summary.totalRecords}
                </p>
                <p className="shrink-0 sm:mt-1 text-lg sm:text-2xl font-bold tabular-nums">
                  {attendanceFiltered.length}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2 p-3.5 sm:block sm:p-5">
                <p className="min-w-0 break-words text-xs text-muted-foreground">
                  {t.reports.summary.totalHours}
                </p>
                <p className="shrink-0 sm:mt-1 text-lg sm:text-2xl font-bold tabular-nums">
                  {totalWorkingHours} {t.app.hrs}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2 p-3.5 sm:block sm:p-5">
                <p className="min-w-0 break-words text-xs text-muted-foreground">
                  {t.reports.summary.totalOvertime}
                </p>
                <p className="shrink-0 sm:mt-1 text-lg sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {totalOvertimeHours} {t.app.hrs}
                </p>
              </CardContent>
            </Card>
          </div>

          {isDesktop ? (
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
                  {visibleAttendanceRows.map((rec) => {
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
                          <p className="font-semibold">
                            {emp ? translateName(emp.fullName, emp.fullNameTa) : ""}
                          </p>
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
          ) : (
            /* Mobile & Tablet Detailed Report Cards */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleAttendanceRows.map((rec) => {
                const emp = empMap.get(rec.employeeId);
                return (
                  <Card key={rec.id} className="cv-card">
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-[165px] flex-1">
                          <p className="break-words text-sm font-bold text-foreground">
                            {emp ? translateName(emp.fullName, emp.fullNameTa) : rec.employeeId}
                          </p>
                          <p className="break-words text-xs text-muted-foreground">
                            {rec.employeeId} • {emp ? translateDept(emp.department) : ""} •{" "}
                            {formatDateDDMMYYYY(rec.date)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AttendanceStatusBadge status={rec.status} />
                          <AttendanceSourceBadge source={rec.source} />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                        <span className="min-w-0 break-words">
                          {t.attendance.table.checkIn}:{" "}
                          <strong className="text-foreground">
                            {rec.checkIn || "-"}
                          </strong>
                        </span>
                        <span className="min-w-0 break-words">
                          {t.attendance.table.checkOut}:{" "}
                          <strong className="text-foreground">
                            {rec.checkOut || "-"}
                          </strong>
                        </span>
                        <span className="min-w-0 break-words">
                          {t.attendance.table.workingHours}:{" "}
                          <strong className="text-foreground">
                            {rec.workingHours} {t.app.hrs}
                          </strong>
                        </span>
                        <span className="min-w-0 break-words">
                          {t.attendance.table.overtime}:{" "}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {rec.overtimeHours} {t.app.hrs}
                          </strong>
                        </span>
                        {reportType === "lateArrivals" && (
                          <span className="col-span-2">
                            {t.reports.lateMinutesCol}:{" "}
                            <Badge variant="warning" className="ml-1 px-2 py-0 text-[11px]">
                              {rec.lateMinutes || 0} {t.app.mins}
                            </Badge>
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {visibleAttendanceRows.length < attendanceFiltered.length && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs sm:text-sm no-print">
              <span className="text-muted-foreground">
                {visibleAttendanceRows.length} / {attendanceFiltered.length}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setVisibleLimit((n) => n + REPORTS_BATCH_SIZE)
                  }
                >
                  +
                  {Math.min(
                    REPORTS_BATCH_SIZE,
                    attendanceFiltered.length - visibleAttendanceRows.length
                  )}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setVisibleLimit(attendanceFiltered.length)}
                >
                  {t.employees.showAll}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
