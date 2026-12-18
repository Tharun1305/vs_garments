import React, {
  Suspense,
  lazy,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useSearchParams } from "react-router-dom";
import { Download, FileBarChart, Pencil, Printer, Search } from "lucide-react";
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
import type { AttendanceRecord } from "@/types";
import { cn } from "@/utils/cn";
import { exportToCSV } from "@/utils/csvExporter";
import {
  formatCurrencyINR,
  formatDateDDMMYYYY,
  getMondayOfWeekISO,
  getMonthOptions,
  getSundayOfWeekISO,
  getTodayISO,
} from "@/utils/dateFormatter";
import { matchesNameSearch } from "@/utils/tamilNames";

const AttendanceFormModal = lazy(() =>
  import("@/components/forms/AttendanceFormModal").then((m) => ({
    default: m.AttendanceFormModal,
  }))
);

const REPORTS_BATCH_SIZE = 25;

type ReportType =
  | "dailyWages"
  | "weeklyWages"
  | "monthlyWages"
  | "dailyAttendance"
  | "monthlyAttendance"
  | "employeeAttendance"
  | "absentEmployees"
  | "lateArrivals"
  | "overtime";

const VALID_REPORT_TYPES: ReportType[] = [
  "dailyWages",
  "weeklyWages",
  "monthlyWages",
  "dailyAttendance",
  "monthlyAttendance",
  "employeeAttendance",
  "absentEmployees",
  "lateArrivals",
  "overtime",
];

export const ReportsPage: React.FC = () => {
  const { language, t, translateName } = useLanguage();
  const [searchParams] = useSearchParams();
  const isDesktop = useMediaQuery("(min-width: 1280px)");
  const settings = useMemo(() => settingsService.get(), []);

  const today = getTodayISO();
  const now = new Date();

  const initialTypeParam = searchParams.get("type") as ReportType | null;
  const [reportType, setReportType] = useState<ReportType>(
    initialTypeParam && VALID_REPORT_TYPES.includes(initialTypeParam)
      ? initialTypeParam
      : "dailyWages"
  );

  useEffect(() => {
    const typeParam = searchParams.get("type") as ReportType | null;
    if (typeParam && VALID_REPORT_TYPES.includes(typeParam)) {
      setReportType(typeParam);
    }
  }, [searchParams]);
  const [dateFilter, setDateFilter] = useState(today);
  const [monthFilter, setMonthFilter] = useState(now.getMonth() + 1);
  const [yearFilter, setYearFilter] = useState(now.getFullYear());
  const [employeeFilter, setEmployeeFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [visibleLimit, setVisibleLimit] = useState(REPORTS_BATCH_SIZE);
  const [refreshTick, setRefreshTick] = useState(0);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(
    null
  );

  const employees = useMemo(() => {
    void refreshTick;
    return employeeService.getAll();
  }, [refreshTick]);
  const allAttendance = useMemo(() => {
    void refreshTick;
    return attendanceService.getAll();
  }, [refreshTick]);

  const empMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  const reportTabs: Array<{ id: ReportType; label: string }> = [
    { id: "dailyWages", label: t.reports.types.dailyWages },
    { id: "weeklyWages", label: t.reports.types.weeklyWages },
    { id: "monthlyWages", label: t.reports.types.monthlyWages },
    { id: "dailyAttendance", label: t.reports.types.dailyAttendance },
    { id: "monthlyAttendance", label: t.reports.types.monthlyAttendance },
    { id: "employeeAttendance", label: t.reports.types.employeeAttendance },
    { id: "absentEmployees", label: t.reports.types.absentEmployees },
    { id: "lateArrivals", label: t.reports.types.lateArrivals },
    { id: "overtime", label: t.reports.types.overtime },
  ];

  const monthPrefix = `${yearFilter}-${String(monthFilter).padStart(2, "0")}`;
  const weekStartISO = useMemo(
    () => getMondayOfWeekISO(dateFilter),
    [dateFilter]
  );
  const weekEndISO = useMemo(
    () => getSundayOfWeekISO(dateFilter),
    [dateFilter]
  );

  const attendanceFiltered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return allAttendance.filter((rec) => {
      const emp = empMap.get(rec.employeeId);
      if (!emp) return false;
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

      if (reportType === "dailyAttendance" || reportType === "dailyWages")
        return rec.date === dateFilter;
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
    reportType,
    employeeFilter,
    deferredSearch,
    dateFilter,
    monthPrefix,
  ]);

  const monthlySummaryRows = useMemo(() => {
    if (
      reportType !== "monthlyAttendance" &&
      reportType !== "weeklyWages" &&
      reportType !== "monthlyWages"
    ) {
      return [];
    }
    const q = deferredSearch.trim().toLowerCase();
    const byEmp = new Map<
      string,
      {
        present: number;
        halfDay: number;
        absent: number;
        overtime: number;
        shift1Days: number;
        shift2Days: number;
        bothShiftsDays: number;
        missingPunches: number;
        totalPayable: number;
      }
    >();
    for (const r of allAttendance) {
      if (reportType === "weeklyWages") {
        if (r.date < weekStartISO || r.date > weekEndISO) continue;
      } else {
        if (!r.date.startsWith(monthPrefix)) continue;
      }
      let stats = byEmp.get(r.employeeId);
      if (!stats) {
        stats = {
          present: 0,
          halfDay: 0,
          absent: 0,
          overtime: 0,
          shift1Days: 0,
          shift2Days: 0,
          bothShiftsDays: 0,
          missingPunches: 0,
          totalPayable: 0,
        };
        byEmp.set(r.employeeId, stats);
      }
      if (r.status === "Present") stats.present += 1;
      else if (r.status === "Half Day") stats.halfDay += 1;
      else if (r.status === "Absent") stats.absent += 1;
      if (r.shiftBreakdown === "Shift 1") stats.shift1Days += 1;
      else if (r.shiftBreakdown === "Shift 2") stats.shift2Days += 1;
      else if (r.shiftBreakdown === "Both") stats.bothShiftsDays += 1;
      if (r.missingPunch) stats.missingPunches += 1;
      if (!empMap.get(r.employeeId)?.attendanceOnly) {
        stats.totalPayable += r.dailyWage || 0;
      }
      stats.overtime += r.overtimeHours;
    }

    return employees
      .filter((e) => e.status === "Active")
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
          shift1Days: 0,
          shift2Days: 0,
          bothShiftsDays: 0,
          missingPunches: 0,
          totalPayable: 0,
        };
        return {
          employee: emp,
          present: stats.present,
          halfDay: stats.halfDay,
          absent: stats.absent,
          shift1Days: stats.shift1Days,
          shift2Days: stats.shift2Days,
          bothShiftsDays: stats.bothShiftsDays,
          missingPunches: stats.missingPunches,
          totalPayable: stats.totalPayable,
          overtime: Math.round(stats.overtime * 10) / 10,
        };
      });
  }, [
    reportType,
    employees,
    deferredSearch,
    allAttendance,
    monthPrefix,
    weekStartISO,
    weekEndISO,
  ]);

  useEffect(() => {
    setVisibleLimit(REPORTS_BATCH_SIZE);
  }, [
    reportType,
    dateFilter,
    monthPrefix,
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

  const { totalWorkingHours, totalOvertimeHours, totalPayableDaily, missingPunchDailyCount } =
    useMemo(() => {
      let wh = 0;
      let ot = 0;
      let pay = 0;
      let miss = 0;
      for (const r of attendanceFiltered) {
        wh += r.workingHours;
        ot += r.overtimeHours;
        if (!empMap.get(r.employeeId)?.attendanceOnly) {
          pay += r.dailyWage || 0;
        }
        if (r.missingPunch) miss += 1;
      }
      return {
        totalWorkingHours: Math.round(wh * 10) / 10,
        totalOvertimeHours: Math.round(ot * 10) / 10,
        totalPayableDaily: pay,
        missingPunchDailyCount: miss,
      };
    }, [attendanceFiltered]);

  const summaryPayableAgg = useMemo(() => {
    let totalPay = 0;
    let shift1 = 0;
    let shift2 = 0;
    let both = 0;
    for (const row of monthlySummaryRows) {
      totalPay += row.totalPayable;
      shift1 += row.shift1Days;
      shift2 += row.shift2Days;
      both += row.bothShiftsDays;
    }
    return { totalPay, shift1, shift2, both };
  }, [monthlySummaryRows]);

  const handleExportCSV = () => {
    if (reportType === "weeklyWages" || reportType === "monthlyWages") {
      const periodName =
        reportType === "weeklyWages"
          ? `weekly-wages-${weekStartISO}-to-${weekEndISO}`
          : `monthly-wages-${monthPrefix}`;
      exportToCSV(
        periodName,
        [
          t.employees.table.employeeId,
          t.employees.table.name,
          t.reports.summary.shift1Count,
          t.reports.summary.shift2Count,
          t.reports.summary.bothShiftsCount,
          t.reports.summary.missingPunches,
          t.reports.summary.totalSalary,
        ],
        monthlySummaryRows
          .filter((row) => !row.employee.attendanceOnly)
          .map((row) => [
            row.employee.id,
            translateName(row.employee.fullName, row.employee.fullNameTa),
            row.shift1Days,
            row.shift2Days,
            row.bothShiftsDays,
            row.missingPunches,
            row.totalPayable,
          ])
      );
      return;
    }

    if (reportType === "monthlyAttendance") {
      exportToCSV(
        `monthly-attendance-${monthPrefix}`,
        [
          t.employees.table.employeeId,
          t.employees.table.name,
          t.attendance.summary.present,
          t.attendance.summary.halfDay,
          t.attendance.summary.absent,
          t.attendance.table.overtime,
        ],
        monthlySummaryRows.map((row) => [
          row.employee.id,
          translateName(row.employee.fullName, row.employee.fullNameTa),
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
        t.attendance.table.checkIn,
        t.attendance.table.checkOut,
        t.attendance.table.workingHours,
        t.attendance.table.shiftWage,
        t.attendance.table.status,
        t.attendance.table.source,
      ],
      attendanceFiltered.map((rec) => {
        const emp = empMap.get(rec.employeeId);
        return [
          formatDateDDMMYYYY(rec.date),
          rec.employeeId,
          emp ? translateName(emp.fullName, emp.fullNameTa) : "",
          rec.checkIn,
          rec.checkOut,
          rec.workingHours,
          emp?.attendanceOnly
            ? "Attendance Only — Wage Not Applicable"
            : `${t.attendance.shifts[rec.shiftBreakdown || "None"]} (₹${rec.dailyWage || 0})`,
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
    reportType === "dailyWages" ||
    reportType === "weeklyWages" ||
    reportType === "dailyAttendance" ||
    reportType === "absentEmployees" ||
    reportType === "lateArrivals";

  const isAggregateSummary =
    reportType === "monthlyAttendance" ||
    reportType === "weeklyWages" ||
    reportType === "monthlyWages";

  const isWageAggregate =
    reportType === "weeklyWages" || reportType === "monthlyWages";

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

            {reportType === "employeeAttendance" && (
              <div className="lg:col-span-4">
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
                  ? "sm:col-span-2 lg:col-span-4"
                  : isDateMode
                    ? "lg:col-span-9"
                    : "lg:col-span-8"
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

      {isAggregateSummary ? (
        monthlySummaryRows.length === 0 ? (
          <EmptyState icon={FileBarChart} title={t.reports.noRecords} />
        ) : (
          <div className="space-y-4">
            {isWageAggregate && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                <Card className="min-w-0">
                  <CardContent className="p-3.5 sm:p-4">
                    <p className="text-xs text-muted-foreground">
                      {t.reports.summary.totalSalary}
                    </p>
                    <p className="mt-1 text-lg sm:text-2xl font-bold text-[#3478F6] tabular-nums">
                      {formatCurrencyINR(summaryPayableAgg.totalPay)}
                    </p>
                    {reportType === "weeklyWages" && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {formatDateDDMMYYYY(weekStartISO)} – {formatDateDDMMYYYY(weekEndISO)}
                      </p>
                    )}
                  </CardContent>
                </Card>
                <Card className="min-w-0">
                  <CardContent className="p-3.5 sm:p-4">
                    <p className="text-xs text-muted-foreground">
                      {t.employees.profile.shift1Days}
                    </p>
                    <p className="mt-1 text-lg sm:text-2xl font-bold tabular-nums">
                      {summaryPayableAgg.shift1}
                    </p>
                  </CardContent>
                </Card>
                <Card className="min-w-0">
                  <CardContent className="p-3.5 sm:p-4">
                    <p className="text-xs text-muted-foreground">
                      {t.employees.profile.shift2Days}
                    </p>
                    <p className="mt-1 text-lg sm:text-2xl font-bold tabular-nums">
                      {summaryPayableAgg.shift2}
                    </p>
                  </CardContent>
                </Card>
                <Card className="min-w-0">
                  <CardContent className="p-3.5 sm:p-4">
                    <p className="text-xs text-muted-foreground">
                      {t.employees.profile.bothShiftsDays}
                    </p>
                    <p className="mt-1 text-lg sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {summaryPayableAgg.both}
                    </p>
                  </CardContent>
                </Card>
              </div>
            )}
            {isDesktop ? (
              <Card className="overflow-hidden print-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.employees.table.employeeId}</TableHead>
                      <TableHead>{t.employees.table.name}</TableHead>
                      {isWageAggregate ? (
                        <>
                          <TableHead>{t.reports.summary.shift1Count}</TableHead>
                          <TableHead>{t.reports.summary.shift2Count}</TableHead>
                          <TableHead>{t.reports.summary.bothShiftsCount}</TableHead>
                          <TableHead>{t.reports.summary.missingPunches}</TableHead>
                          <TableHead className="text-right">
                            {t.reports.summary.totalSalary}
                          </TableHead>
                        </>
                      ) : (
                        <>
                          <TableHead>{t.attendance.summary.present}</TableHead>
                          <TableHead>{t.attendance.summary.halfDay}</TableHead>
                          <TableHead>{t.attendance.summary.absent}</TableHead>
                          <TableHead>{t.attendance.table.overtime}</TableHead>
                        </>
                      )}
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
                        {isWageAggregate ? (
                          <>
                            <TableCell>{row.shift1Days}</TableCell>
                            <TableCell>{row.shift2Days}</TableCell>
                            <TableCell className="font-semibold text-emerald-600 dark:text-emerald-400">
                              {row.bothShiftsDays}
                            </TableCell>
                            <TableCell>
                              {row.missingPunches > 0 ? (
                                <Badge variant="warning">{row.missingPunches}</Badge>
                              ) : (
                                "0"
                              )}
                            </TableCell>
                            <TableCell className="text-right font-bold text-[#3478F6] tabular-nums">
                              {formatCurrencyINR(row.totalPayable)}
                            </TableCell>
                          </>
                        ) : (
                          <>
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
                          </>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            ) : (
              /* Mobile & Tablet Summary Cards */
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
                            {row.employee.id}
                          </p>
                        </div>
                        {isWageAggregate ? (
                          <Badge variant="default" className="text-sm font-bold">
                            {formatCurrencyINR(row.totalPayable)}
                          </Badge>
                        ) : (
                          <Badge variant="outline">
                            {t.attendance.table.overtime}: {row.overtime} {t.app.hrs}
                          </Badge>
                        )}
                      </div>
                      {isWageAggregate ? (
                        <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2.5 text-center text-xs">
                          <div>
                            <p className="text-muted-foreground">
                              {t.reports.summary.shift1Count}
                            </p>
                            <p className="mt-0.5 text-base font-bold">{row.shift1Days}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">
                              {t.reports.summary.shift2Count}
                            </p>
                            <p className="mt-0.5 text-base font-bold">{row.shift2Days}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">
                              {t.reports.summary.bothShiftsCount}
                            </p>
                            <p className="mt-0.5 text-base font-bold text-emerald-600 dark:text-emerald-400">
                              {row.bothShiftsDays}
                            </p>
                          </div>
                        </div>
                      ) : (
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
                      )}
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
          </div>
        )
      ) : attendanceFiltered.length === 0 ? (
        <EmptyState icon={FileBarChart} title={t.reports.noRecords} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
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
                  {t.reports.summary.totalSalary}
                </p>
                <p className="shrink-0 sm:mt-1 text-lg sm:text-2xl font-bold text-[#3478F6] tabular-nums">
                  {formatCurrencyINR(totalPayableDaily)}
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
                  {missingPunchDailyCount > 0
                    ? t.reports.summary.missingPunches
                    : t.reports.summary.totalOvertime}
                </p>
                <p
                  className={
                    missingPunchDailyCount > 0
                      ? "shrink-0 sm:mt-1 text-lg sm:text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums"
                      : "shrink-0 sm:mt-1 text-lg sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums"
                  }
                >
                  {missingPunchDailyCount > 0
                    ? missingPunchDailyCount
                    : `${totalOvertimeHours} ${t.app.hrs}`}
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
                    <TableHead>{t.attendance.table.shiftWage}</TableHead>
                    <TableHead>{t.attendance.table.status}</TableHead>
                    <TableHead className="text-right no-print">
                      {t.attendance.table.actions}
                    </TableHead>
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
                        <TableCell className="whitespace-nowrap">
                          <Badge
                            variant={
                              rec.missingPunch
                                ? "warning"
                                : (rec.dailyWage || 0) >= 550
                                  ? "success"
                                  : (rec.dailyWage || 0) > 0
                                    ? "secondary"
                                    : "outline"
                            }
                          >
                            {t.attendance.shifts[rec.shiftBreakdown || "None"]} •{" "}
                            {formatCurrencyINR(rec.dailyWage || 0)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <AttendanceStatusBadge status={rec.status} />
                            <AttendanceSourceBadge source={rec.source} />
                          </div>
                        </TableCell>
                        <TableCell className="text-right no-print">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingRecord(rec)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {t.reports.editWageRow}
                          </Button>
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
                            {rec.employeeId} • {formatDateDDMMYYYY(rec.date)}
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
                          {t.attendance.table.shiftWage}:{" "}
                          <strong className="text-[#3478F6]">
                            {t.attendance.shifts[rec.shiftBreakdown || "None"]} •{" "}
                            {formatCurrencyINR(rec.dailyWage || 0)}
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
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full no-print"
                        onClick={() => setEditingRecord(rec)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {t.reports.editWageRow}
                      </Button>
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

      {editingRecord && (
        <Suspense fallback={null}>
          <AttendanceFormModal
            open={Boolean(editingRecord)}
            onOpenChange={(open) => {
              if (!open) setEditingRecord(null);
            }}
            employees={employees}
            editingRecord={editingRecord}
            onSaved={() => {
              setEditingRecord(null);
              setRefreshTick((v) => v + 1);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
