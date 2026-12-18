import React, { Suspense, lazy, useCallback, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BarChart3,
  CalendarCheck,
  CalendarCheck2,
  Fingerprint,
  History,
  IndianRupee,
  Phone,
  RefreshCw,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import { EmployeeAvatar } from "@/components/common/EmployeeAvatar";
import { PageHeader } from "@/components/common/PageHeader";
import {
  AttendanceSourceBadge,
  AttendanceStatusBadge,
  DeviceStatusBadge,
} from "@/components/common/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AlertsVerificationCard } from "@/pages/Dashboard/AlertsVerificationCard";
import { WeeklySalaryCard } from "@/pages/Dashboard/WeeklySalaryCard";
import { useLanguage } from "@/hooks/useLanguage";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useTheme } from "@/hooks/useTheme";
import { useToast } from "@/hooks/useToast";
import { attendanceService } from "@/services/attendanceService";
import { biometricService } from "@/services/biometricService";
import { employeeService } from "@/services/employeeService";
import { weeklySalaryService } from "@/services/weeklySalaryService";
import type { AttendanceRecord } from "@/types";
import { exportToCSV } from "@/utils/csvExporter";
import {
  formatCurrencyINR,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  getTodayISO,
} from "@/utils/dateFormatter";
import { matchesNameSearch } from "@/utils/tamilNames";

const AttendanceTrendChart = lazy(
  () => import("@/pages/Dashboard/AttendanceTrendChart")
);
const EmployeeFormModal = lazy(() =>
  import("@/components/forms/EmployeeFormModal").then((m) => ({
    default: m.EmployeeFormModal,
  }))
);
const AttendanceFormModal = lazy(() =>
  import("@/components/forms/AttendanceFormModal").then((m) => ({
    default: m.AttendanceFormModal,
  }))
);

export const DashboardPage: React.FC = () => {
  const { language, t, translateName, translateDeviceName, formatText } = useLanguage();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isMdUp = useMediaQuery("(min-width: 768px)");

  const [refreshTick, setRefreshTick] = useState(0);
  const [addEmpOpen, setAddEmpOpen] = useState(false);
  const [markAttOpen, setMarkAttOpen] = useState(false);
  const [editingAttendance, setEditingAttendance] =
    useState<AttendanceRecord | null>(null);
  const [syncingDeviceId, setSyncingDeviceId] = useState<string | null>(null);
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>("");
  const [weeklySearch, setWeeklySearch] = useState<string>("");
  const [dailySalarySearch, setDailySalarySearch] = useState<string>("");
  const [showAllDailySalary, setShowAllDailySalary] = useState(false);

  const today = getTodayISO();

  const data = useMemo(() => {
    void refreshTick;
    const employees = employeeService.getAll();
    const activeEmployees = employees.filter((e) => e.status === "Active");
    const allAttendance = attendanceService.getAll();
    const todayAttendance = allAttendance.filter((r) => r.date === today);
    const devices = biometricService.getDevices();
    const routerIp = biometricService.getRouterIp();
    const holidays = attendanceService.getUpcomingHolidays();

    const presentRecords = todayAttendance.filter(
      (r) => r.status === "Present" || r.status === "Half Day"
    );
    const absentRecords = todayAttendance.filter((r) => r.status === "Absent");
    const missingPunchRecords = todayAttendance.filter((r) => r.missingPunch);
    const pendingVerificationRecords = todayAttendance.filter(
      (r) => r.pendingVerification && !r.missingPunch
    );
    const primaryDevice = devices[0] || null;
    const weeklyData = weeklySalaryService.syncAndGetAll();

    const empMap = new Map(employees.map((e) => [e.id, e]));

    let todayPayable = 0;
    let dayShiftCount = 0;
    let fullDayCount = 0;
    for (const r of todayAttendance) {
      if (!empMap.get(r.employeeId)?.attendanceOnly) {
        todayPayable += r.dailyWage || 0;
      }
      if (r.shiftBreakdown === "Both") fullDayCount += 1;
      else if (r.shiftBreakdown === "Shift 1") dayShiftCount += 1;
    }

    const dateCounts = new Map<
      string,
      { present: number; absentOrLeave: number }
    >();
    for (const r of allAttendance) {
      const emp = empMap.get(r.employeeId);
      if (!emp || emp.status !== "Active") continue;
      let bucket = dateCounts.get(r.date);
      if (!bucket) {
        bucket = { present: 0, absentOrLeave: 0 };
        dateCounts.set(r.date, bucket);
      }
      if (r.status === "Present" || r.status === "Half Day") {
        bucket.present += 1;
      } else if (
        r.status === "Absent" ||
        r.status === "Paid Leave" ||
        r.status === "Unpaid Leave"
      ) {
        bucket.absentOrLeave += 1;
      }
    }

    const recentDates = Array.from(dateCounts.keys()).sort().slice(-7);
    const trendData = recentDates.map((date) => {
      const counts = dateCounts.get(date) || { present: 0, absentOrLeave: 0 };
      const [, m, d] = date.split("-");
      return {
        label: d && m ? `${d}/${m}` : date,
        present: counts.present,
        absentOrLeave: counts.absentOrLeave,
      };
    });

    return {
      employees,
      activeEmployees,
      presentCount: presentRecords.length,
      absentCount: absentRecords.length,
      primaryDevice,
      routerIp,
      absentList: absentRecords
        .map((r) => ({ record: r, employee: empMap.get(r.employeeId) }))
        .filter((x) => Boolean(x.employee)),
      missingPunchList: missingPunchRecords
        .map((r) => ({ record: r, employee: empMap.get(r.employeeId) }))
        .filter((x) => Boolean(x.employee)),
      pendingVerificationList: pendingVerificationRecords
        .map((r) => ({ record: r, employee: empMap.get(r.employeeId) }))
        .filter((x) => Boolean(x.employee)),
      todayAttendanceRows: activeEmployees.map((emp) => ({
        employee: emp,
        record: todayAttendance.find((r) => r.employeeId === emp.id) || null,
      })),
      weeklyData,
      todayPayable,
      dayShiftCount,
      fullDayCount,
      pendingVerificationCount: pendingVerificationRecords.length,
      recentCheckins: presentRecords
        .slice(0, 5)
        .map((r) => ({ record: r, employee: empMap.get(r.employeeId) }))
        .filter((x) => Boolean(x.employee)),
      devices,
      holidays: holidays.slice(0, 3),
      trendData,
    };
  }, [refreshTick, today]);

  const handleQuickMarkPresent = useCallback(
    (employeeId: string) => {
      attendanceService.upsertRecord({
        employeeId,
        date: today,
        status: "Present",
        checkIn: "09:00",
        checkOut: "18:00",
        source: "Manual",
        notes: "Marked present from Dashboard",
      });
      showToast(t.attendance.toast.saved, "success");
      setRefreshTick((v) => v + 1);
    },
    [today, showToast, t.attendance.toast.saved]
  );

  const handleQuickSyncDevice = useCallback(
    (deviceId: string) => {
      setSyncingDeviceId(deviceId);
      setTimeout(() => {
        try {
          const res = biometricService.simulateSync(deviceId);
          showToast(
            formatText(t.biometric.toast.syncSuccess, {
              count: res.syncedCount,
              name: res.device.name,
            }),
            "success"
          );
        } catch {
          const dev = data.devices.find((d) => d.id === deviceId);
          showToast(
            formatText(t.biometric.toast.syncDisconnected, {
              name: dev?.name || "",
            }),
            "warning"
          );
        } finally {
          setSyncingDeviceId(null);
          setRefreshTick((v) => v + 1);
        }
      }, 450);
    },
    [data.devices, formatText, showToast, t.biometric.toast.syncDisconnected, t.biometric.toast.syncSuccess]
  );

  const handleQuickVerifyWage = useCallback(
    (employeeId: string, date: string, approvedWage: number) => {
      attendanceService.verifyRecord(employeeId, date, approvedWage);
      const { allWeeks } = weeklySalaryService.syncAndGetAll();
      void weeklySalaryService.persistToBackend(
        attendanceService.getAll(),
        allWeeks
      );
      showToast(t.attendance.toast.updated, "success");
      setRefreshTick((v) => v + 1);
    },
    [showToast, t.attendance.toast.updated]
  );

  const activeWeekReport = useMemo(() => {
    const target = selectedWeekStart || data.weeklyData.currentWeek.weekStart;
    return (
      data.weeklyData.allWeeks.find((w) => w.weekStart === target) ||
      data.weeklyData.currentWeek
    );
  }, [selectedWeekStart, data.weeklyData]);

  const filteredWeeklyRows = useMemo(() => {
    const q = weeklySearch.trim().toLowerCase();
    if (!q) return activeWeekReport.employees;
    return activeWeekReport.employees.filter(
      (row) =>
        matchesNameSearch(row.employeeName, q, row.employeeNameTa) ||
        row.employeeId.toLowerCase().includes(q)
    );
  }, [activeWeekReport, weeklySearch]);

  const filteredDailySalaryRows = useMemo(() => {
    const q = dailySalarySearch.trim().toLowerCase();
    if (!q) return data.todayAttendanceRows;
    return data.todayAttendanceRows.filter(
      ({ employee }) =>
        matchesNameSearch(employee.fullName, q, employee.fullNameTa) ||
        employee.id.toLowerCase().includes(q)
    );
  }, [data.todayAttendanceRows, dailySalarySearch]);

  const handleDownloadWeeklyReport = () => {
    exportToCSV(
      `weekly-salary-${activeWeekReport.weekStart}-to-${activeWeekReport.weekEnd}`,
      [
        t.employees.table.employeeId,
        t.employees.table.name,
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri",
        "Sat",
        "Sun",
        t.dashboard.shift1CountLabel,
        t.dashboard.bothShiftsCountLabel,
        t.reports.summary.totalSalary,
      ],
      activeWeekReport.employees.map((row) => [
        row.employeeId,
        translateName(row.employeeName, row.employeeNameTa),
        ...row.days.map((d) => d.dailyWage),
        row.dayShiftDays,
        row.fullDayDays,
        row.weeklyTotal,
      ])
    );
  };

  const summaryCards = [
    {
      title: t.dashboard.totalEmployees,
      value: String(data.employees.length),
      hint: `${data.activeEmployees.length} ${t.dashboard.activeStaffHint}`,
      icon: Users,
      iconClass: "border border-border bg-muted text-foreground",
      to: "/employees",
    },
    {
      title: t.dashboard.presentToday,
      value: String(data.presentCount),
      hint: `${t.dashboard.todayBannerPrefix} ${data.presentCount} ${t.dashboard.todayBannerSuffix}`,
      icon: UserCheck,
      iconClass: "border border-border bg-muted text-foreground",
      to: "/attendance",
    },
    {
      title: t.dashboard.absentToday,
      value: String(data.absentCount),
      hint: formatDateDDMMYYYY(today),
      icon: UserX,
      iconClass: "border border-border bg-muted text-foreground",
      to: "/attendance",
    },
    {
      title: t.dashboard.todaysPayable,
      value: formatCurrencyINR(data.todayPayable),
      hint: t.dashboard.todaysPayableHint,
      icon: IndianRupee,
      iconClass: "border border-border bg-muted text-[#3478F6]",
      to: "/reports",
    },
    {
      title: t.dashboard.currentWeekPayable,
      value: formatCurrencyINR(data.weeklyData.currentWeek.totalPayable),
      hint: `${formatDateDDMMYYYY(data.weeklyData.currentWeek.weekStart)} – ${formatDateDDMMYYYY(data.weeklyData.currentWeek.weekEnd)}`,
      icon: History,
      iconClass: "border border-border bg-muted text-emerald-600 dark:text-emerald-400",
      to: "/reports",
    },
    {
      title: t.dashboard.biometricOnline,
      value: data.primaryDevice
        ? t.biometric.statuses[data.primaryDevice.status]
        : t.biometric.statuses.Disconnected,
      valueClass:
        data.primaryDevice?.status === "Connected"
          ? "text-base sm:text-lg text-emerald-600 dark:text-emerald-400"
          : "text-base sm:text-lg text-red-600 dark:text-red-400",
      hint: "",
      icon: Fingerprint,
      iconClass: "border border-border bg-muted text-foreground",
      to: "/biometric",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t.dashboard.title} />

      {/* Six KPI Cards (1-col <412px, 2-col 412px+, 3-col lg+, 6-col 2xl+) */}
      <div className="grid grid-cols-1 min-[412px]:grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.title} to={card.to} className="group block h-full min-w-0">
              <Card className="h-full min-w-0 surface-card-interactive flex flex-col justify-between">
                <CardContent className="flex h-full flex-row min-[412px]:flex-col items-center min-[412px]:items-stretch justify-between gap-3 p-3.5 sm:p-5">
                  <div className="flex min-w-0 flex-1 items-center min-[412px]:items-start justify-between gap-3 min-[412px]:gap-2">
                    <div
                      className={`flex min-[412px]:hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg ${card.iconClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="min-w-0 break-words text-xs sm:text-sm font-medium leading-snug text-muted-foreground">
                        {card.title}
                      </p>
                      {card.hint && (
                        <p className="mt-0.5 min-[412px]:hidden break-words text-[11px] font-medium leading-snug text-muted-foreground">
                          {card.hint}
                        </p>
                      )}
                    </div>
                    <div
                      className={`hidden min-[412px]:flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${card.iconClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="shrink-0 min-[412px]:shrink text-right min-[412px]:text-left">
                    <p
                      className={`min-[412px]:mt-1.5 sm:mt-2 break-words font-bold tracking-tight tabular-nums ${
                        "valueClass" in card && card.valueClass
                          ? card.valueClass
                          : "text-xl sm:text-2xl text-foreground"
                      }`}
                    >
                      {card.value}
                    </p>
                    {card.hint && (
                      <p className="hidden min-[412px]:block mt-2.5 sm:mt-4 break-words text-[11px] sm:text-xs font-medium leading-snug text-muted-foreground">
                        {card.hint}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Quick Actions — compact 1-row action bar */}
      <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Button
          className="min-h-[42px] h-auto min-w-0 w-full flex-row justify-start min-[390px]:justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium"
          onClick={() => setAddEmpOpen(true)}
        >
          <UserPlus className="h-4 w-4 shrink-0" />
          <span className="break-words leading-snug">{t.dashboard.addEmployee}</span>
        </Button>
        <Button
          variant="outline"
          className="min-h-[42px] h-auto min-w-0 w-full flex-row justify-start min-[390px]:justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium"
          onClick={() => {
            setEditingAttendance(null);
            setMarkAttOpen(true);
          }}
        >
          <CalendarCheck2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="break-words leading-snug">{t.dashboard.markAttendance}</span>
        </Button>
        <Button
          variant="outline"
          className="min-h-[42px] h-auto min-w-0 w-full flex-row justify-start min-[390px]:justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium"
          onClick={() => navigate("/biometric")}
        >
          <Fingerprint className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="break-words leading-snug">{t.dashboard.manageBiometric}</span>
        </Button>
        <Button
          variant="outline"
          className="min-h-[42px] h-auto min-w-0 w-full flex-row justify-start min-[390px]:justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium"
          onClick={() => navigate("/reports")}
        >
          <BarChart3 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="break-words leading-snug">{t.dashboard.viewReports}</span>
        </Button>
      </div>

      {/* Pending Verification / Missing Punch Alerts (shown only when attention is needed) */}
      {(data.missingPunchList.length > 0 ||
        data.pendingVerificationList.length > 0) && (
        <AlertsVerificationCard
          missingPunchList={data.missingPunchList}
          pendingVerificationList={data.pendingVerificationList}
          onEditRecord={(record) => {
            setEditingAttendance(record);
            setMarkAttOpen(true);
          }}
          onQuickVerifyWage={handleQuickVerifyWage}
        />
      )}

      {/* Salary Overview: Clean Tabbed View (Weekly Salary & Today's Salary) */}
      <Tabs defaultValue="weekly" className="w-full">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="weekly" className="gap-1.5">
              <History className="h-3.5 w-3.5" />
              <span>{t.dashboard.weeklySalaryTitle}</span>
            </TabsTrigger>
            <TabsTrigger value="daily" className="gap-1.5">
              <UserCheck className="h-3.5 w-3.5" />
              <span>{t.dashboard.todayEmployeeSalaryTitle}</span>
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline" className="gap-1 font-medium">
              <IndianRupee className="h-3 w-3 text-[#3478F6]" />
              {t.dashboard.shift1CountLabel}:{" "}
              <strong className="text-foreground">{data.dayShiftCount}</strong>
            </Badge>
            <Badge variant="outline" className="gap-1 font-medium">
              {t.dashboard.bothShiftsCountLabel}:{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {data.fullDayCount}
              </strong>
            </Badge>
            {data.pendingVerificationCount > 0 && (
              <Badge variant="outline" className="gap-1 font-medium">
                {t.dashboard.pendingVerificationLabel}:{" "}
                <strong className="text-amber-600 dark:text-amber-400">
                  {data.pendingVerificationCount}
                </strong>
              </Badge>
            )}
          </div>
        </div>

        <TabsContent value="weekly" className="mt-3">
          <WeeklySalaryCard
            allWeeks={data.weeklyData.allWeeks}
            activeWeekReport={activeWeekReport}
            filteredRows={filteredWeeklyRows}
            weeklySearch={weeklySearch}
            onSelectWeek={setSelectedWeekStart}
            onSearchChange={setWeeklySearch}
            onDownloadCsv={handleDownloadWeeklyReport}
          />
        </TabsContent>

        <TabsContent value="daily" className="mt-3">
          <Card className="min-w-0 overflow-hidden">
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <UserCheck className="h-4 w-4 text-muted-foreground" />
            <span>{t.dashboard.todayEmployeeSalaryTitle}</span>
          </CardTitle>
          <div className="flex items-center gap-2">
            <Input
              value={dailySalarySearch}
              onChange={(e) => setDailySalarySearch(e.target.value)}
              placeholder={t.app.searchPlaceholder}
              className="h-8 w-44 text-xs"
            />
            {filteredDailySalaryRows.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllDailySalary((prev) => !prev)}
                className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                {showAllDailySalary
                  ? `${language === "ta" ? "சுருக்கு" : "Show Less"} ↑`
                  : `${t.dashboard.viewAll} →`}
              </button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0 sm:px-6 sm:pb-4">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.employees.table.employeeId}</TableHead>
                  <TableHead>{t.employees.table.name}</TableHead>
                  <TableHead>{t.attendance.table.checkIn}</TableHead>
                  <TableHead>{t.attendance.table.checkOut}</TableHead>
                  <TableHead>{t.attendance.table.status}</TableHead>
                  <TableHead className="text-right">
                    {t.attendance.table.shiftWage}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(showAllDailySalary
                  ? filteredDailySalaryRows
                  : filteredDailySalaryRows.slice(0, 8)
                ).map(({ employee, record }) => (
                  <TableRow key={employee.id}>
                    <TableCell className="font-semibold text-primary">
                      {employee.id}
                    </TableCell>
                    <TableCell className="font-medium">
                      {translateName(employee.fullName, employee.fullNameTa)}
                    </TableCell>
                    <TableCell>{record?.checkIn || "-"}</TableCell>
                    <TableCell>{record?.checkOut || "-"}</TableCell>
                    <TableCell>
                      {record ? (
                        <AttendanceStatusBadge status={record.status} />
                      ) : (
                        <Badge variant="outline">--</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-bold tabular-nums">
                      {record ? (
                        <span
                          className={
                            record.pendingVerification
                              ? "text-amber-600 dark:text-amber-400"
                              : (record.dailyWage || 0) >= 550
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-[#3478F6]"
                          }
                        >
                          {t.attendance.shifts[record.shiftBreakdown || "None"]} •{" "}
                          {formatCurrencyINR(record.dailyWage || 0)}
                        </span>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {filteredDailySalaryRows.length > 8 && (
            <div className="px-4 py-2.5 text-xs text-muted-foreground flex items-center justify-between border-t border-border">
              <span>
                {showAllDailySalary
                  ? filteredDailySalaryRows.length
                  : 8}{" "}
                / {filteredDailySalaryRows.length}
              </span>
              <button
                type="button"
                onClick={() => setShowAllDailySalary((prev) => !prev)}
                className="font-semibold text-primary hover:underline cursor-pointer"
              >
                {showAllDailySalary
                  ? `${language === "ta" ? "சுருக்கு" : "Show Less"} ↑`
                  : `${t.dashboard.viewAll} →`}
              </button>
            </div>
          )}
        </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Main Section: 7-Day Attendance Chart & Biometric Device Status */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[13fr_7fr]">
        <Card className="flex min-w-0 flex-col overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <CardTitle className="min-w-0 flex-1 break-words text-base font-bold">
              {t.dashboard.attendanceSummaryChart}
            </CardTitle>
            <Link
              to="/attendance"
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="flex-1 min-w-0">
            {!isMdUp ? (
              /* Mobile-First Daily Breakdown Bars (<768px) */
              <div className="space-y-3">
                {data.trendData.map((row) => {
                  const total = Math.max(1, row.present + row.absentOrLeave);
                  const presentPct = Math.round((row.present / total) * 100);
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                        <span className="min-w-0 break-words font-semibold text-foreground">
                          {row.label}
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          <strong className="text-[#3478F6]">{row.present}</strong>{" "}
                          {t.dashboard.presentLabel}
                          {row.absentOrLeave > 0 && (
                            <>
                              {" • "}
                              <strong className="text-foreground">
                                {row.absentOrLeave}
                              </strong>{" "}
                              {t.dashboard.absentLabel}
                            </>
                          )}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-[#3478F6] transition-[width] duration-200"
                          style={{ width: `${presentPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Tablet/Desktop Lazy-Loaded Recharts Bar Chart */
              <Suspense
                fallback={
                  <div className="h-[300px] w-full animate-pulse rounded-lg bg-muted/40" />
                }
              >
                <AttendanceTrendChart
                  data={data.trendData}
                  theme={theme}
                  presentLabel={t.dashboard.presentLabel}
                  absentLabel={t.dashboard.absentLabel}
                />
              </Suspense>
            )}
          </CardContent>
        </Card>

        {/* Biometric Device Status */}
        <Card className="flex min-w-0 flex-col overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <CardTitle className="flex min-w-0 flex-1 items-center gap-2 text-base font-bold">
              <Fingerprint className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="break-words">
                {t.dashboard.biometricDeviceStatus}
              </span>
            </CardTitle>
            <Link
              to="/biometric"
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {data.devices.map((dev) => (
              <div
                key={dev.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-3"
              >
                <div className="min-w-[155px] flex-1">
                  <p className="break-words text-sm font-bold leading-snug text-foreground">
                    {translateDeviceName(dev.name)}
                  </p>
                  <p className="break-words text-xs text-muted-foreground">
                    {dev.model} • {dev.ipAddress}
                  </p>
                  <p className="mt-1 break-words text-[11px] text-muted-foreground">
                    {formatDateTimeDDMMYYYY(dev.lastSync)}
                  </p>
                </div>
                <div className="flex flex-wrap sm:flex-col items-center sm:items-end gap-2">
                  <DeviceStatusBadge status={dev.status} />
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 text-xs"
                    disabled={syncingDeviceId === dev.id}
                    onClick={() => handleQuickSyncDevice(dev.id)}
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${
                        syncingDeviceId === dev.id ? "animate-spin" : ""
                      }`}
                    />
                    {t.dashboard.syncNow}
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Section: Recent Attendance Activity (Left) & Absent Employees + Holidays (Right) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Recent Attendance Activity */}
        <Card className="flex min-w-0 flex-col overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <CardTitle className="flex min-w-0 flex-1 items-center gap-2 text-base font-bold">
              <CalendarCheck2 className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="break-words">{t.dashboard.recentActivityTitle}</span>
            </CardTitle>
            <Link
              to="/attendance"
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5">
            {data.recentCheckins.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {t.app.noData}
              </p>
            ) : (
              data.recentCheckins.map(({ record, employee }) =>
                employee ? (
                  <div
                    key={record.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-border bg-background p-3"
                  >
                    <div className="flex min-w-[160px] flex-1 items-center gap-3">
                      <EmployeeAvatar
                        name={employee.fullName}
                        photo={employee.photo}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/employees/${employee.id}`}
                          className="block break-words text-sm font-bold leading-snug text-foreground hover:text-primary transition-colors"
                        >
                          {translateName(employee.fullName, employee.fullNameTa)}
                        </Link>
                        <p className="break-words text-xs leading-snug text-muted-foreground">
                          {employee.id} •{" "}
                          {t.dashboard.checkedInAt} {record.checkIn || "—"}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="font-semibold">
                        {formatCurrencyINR(record.dailyWage || 0)}
                      </Badge>
                      <AttendanceStatusBadge status={record.status} />
                      <AttendanceSourceBadge source={record.source} />
                    </div>
                  </div>
                ) : null
              )
            )}
          </CardContent>
        </Card>

        {/* Absent Employees Today & Upcoming Holidays */}
        <Card className="flex min-w-0 flex-col overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
            <CardTitle className="flex min-w-0 flex-1 items-center gap-2 text-base font-bold">
              <UserX className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="break-words">{t.dashboard.absentEmployees}</span>
            </CardTitle>
            <Link
              to="/attendance"
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {data.absentList.length === 0 ? (
              <div className="flex items-center justify-center gap-2.5 rounded-lg border border-border bg-muted/40 p-5 text-foreground">
                <CalendarCheck className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <p className="text-sm font-medium">
                  {t.dashboard.noAbsentToday}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.absentList.map(({ record, employee }) =>
                  employee ? (
                    <div
                      key={record.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-3"
                    >
                      <div className="flex min-w-[160px] flex-1 items-center gap-3">
                        <EmployeeAvatar
                          name={employee.fullName}
                          photo={employee.photo}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-bold text-foreground">
                            {translateName(employee.fullName, employee.fullNameTa)} ({employee.id})
                          </p>
                          <p className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Phone className="h-3 w-3 shrink-0" />
                            <span>{employee.phone}</span>
                          </p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="success"
                        className="h-8 px-2.5 text-xs"
                        onClick={() => handleQuickMarkPresent(employee.id)}
                      >
                        {t.dashboard.markPresentNow}
                      </Button>
                    </div>
                  ) : null
                )}
              </div>
            )}

            <div className="border-t border-border/50 pt-3">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t.dashboard.upcomingHolidays}
              </h4>
              {data.holidays.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t.dashboard.noHolidays}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {data.holidays.map((hol) => (
                    <div
                      key={hol.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    >
                      <span className="min-w-0 break-words font-medium">
                        {language === "ta" ? hol.nameTa : hol.name}
                      </span>
                      <span className="shrink-0 text-xs font-medium text-muted-foreground">
                        {formatDateDDMMYYYY(hol.date)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Action Modals (mounted lazily only when opened) */}
      {addEmpOpen && (
        <Suspense fallback={null}>
          <EmployeeFormModal
            open={addEmpOpen}
            onOpenChange={setAddEmpOpen}
            onSaved={() => setRefreshTick((v) => v + 1)}
          />
        </Suspense>
      )}

      {markAttOpen && (
        <Suspense fallback={null}>
          <AttendanceFormModal
            open={markAttOpen}
            onOpenChange={(open) => {
              setMarkAttOpen(open);
              if (!open) setEditingAttendance(null);
            }}
            employees={data.employees}
            initialDate={today}
            editingRecord={editingAttendance}
            onSaved={() => {
              setEditingAttendance(null);
              setRefreshTick((v) => v + 1);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
