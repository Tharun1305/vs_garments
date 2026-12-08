import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  CalendarCheck,
  CalendarCheck2,
  CalendarDays,
  Fingerprint,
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
import { AttendanceFormModal } from "@/components/forms/AttendanceFormModal";
import { EmployeeFormModal } from "@/components/forms/EmployeeFormModal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { useToast } from "@/hooks/useToast";
import { attendanceService } from "@/services/attendanceService";
import { biometricService } from "@/services/biometricService";
import { employeeService } from "@/services/employeeService";
import { settingsService } from "@/services/settingsService";
import {
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  getTodayISO,
} from "@/utils/dateFormatter";

export const DashboardPage: React.FC = () => {
  const { language, t, translateDept, formatText } = useLanguage();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [refreshTick, setRefreshTick] = useState(0);
  const [addEmpOpen, setAddEmpOpen] = useState(false);
  const [markAttOpen, setMarkAttOpen] = useState(false);
  const [syncingDeviceId, setSyncingDeviceId] = useState<string | null>(null);

  const today = getTodayISO();

  const data = useMemo(() => {
    void refreshTick;
    const employees = employeeService.getAll();
    const activeEmployees = employees.filter((e) => e.status === "Active");
    const todayAttendance = attendanceService.getByDate(today);
    const devices = biometricService.getDevices();
    const holidays = attendanceService.getUpcomingHolidays();
    const settings = settingsService.get();

    const presentRecords = todayAttendance.filter(
      (r) => r.status === "Present" || r.status === "Half Day"
    );
    const absentRecords = todayAttendance.filter((r) => r.status === "Absent");
    const connectedDevicesCount = devices.filter(
      (d) => d.status === "Connected"
    ).length;

    const empMap = new Map(employees.map((e) => [e.id, e]));

    const deptData = settings.employee.departments.map((dept) => {
      const deptEmployees = activeEmployees.filter((e) => e.department === dept);
      const deptIds = new Set(deptEmployees.map((e) => e.id));
      const deptRecords = todayAttendance.filter((r) =>
        deptIds.has(r.employeeId)
      );
      const present = deptRecords.filter(
        (r) => r.status === "Present" || r.status === "Half Day"
      ).length;
      const absentOrLeave = deptRecords.filter(
        (r) =>
          r.status === "Absent" ||
          r.status === "Paid Leave" ||
          r.status === "Unpaid Leave"
      ).length;
      return {
        dept: translateDept(dept),
        present,
        absentOrLeave,
      };
    });

    return {
      employees,
      activeEmployees,
      presentCount: presentRecords.length,
      absentCount: absentRecords.length,
      connectedDevicesCount,
      totalDevicesCount: devices.length,
      absentList: absentRecords
        .map((r) => ({ record: r, employee: empMap.get(r.employeeId) }))
        .filter((x) => Boolean(x.employee)),
      recentCheckins: presentRecords
        .slice(0, 5)
        .map((r) => ({ record: r, employee: empMap.get(r.employeeId) }))
        .filter((x) => Boolean(x.employee)),
      devices,
      holidays: holidays.slice(0, 3),
      deptData,
    };
  }, [refreshTick, today, translateDept]);

  const handleQuickMarkPresent = (employeeId: string) => {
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
  };

  const handleQuickSyncDevice = (deviceId: string) => {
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
    }, 650);
  };

  const summaryCards = [
    {
      title: t.dashboard.totalEmployees,
      value: String(data.activeEmployees.length),
      hint: t.dashboard.activeStaffHint,
      icon: Users,
      iconClass:
        "bg-blue-500/15 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400",
      to: "/employees",
    },
    {
      title: t.dashboard.presentToday,
      value: String(data.presentCount),
      hint: `${t.dashboard.todayBannerPrefix} ${data.presentCount} ${t.dashboard.todayBannerSuffix}`,
      icon: UserCheck,
      iconClass:
        "bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400",
      to: "/attendance",
    },
    {
      title: t.dashboard.absentToday,
      value: String(data.absentCount),
      hint: formatDateDDMMYYYY(today),
      icon: UserX,
      iconClass:
        "bg-rose-500/15 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400",
      to: "/attendance",
    },
    {
      title: t.dashboard.biometricOnline,
      value: `${data.connectedDevicesCount} / ${data.totalDevicesCount}`,
      hint: t.dashboard.biometricHint,
      icon: Fingerprint,
      iconClass:
        "bg-indigo-500/15 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400",
      to: "/biometric",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.dashboard.title}
        subtitle={t.dashboard.subtitle}
        actions={
          <div className="inline-flex items-center gap-2.5 rounded-2xl glass-panel px-4 py-2.5 text-sm font-semibold text-foreground">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500 animate-pulse" />
            <CalendarDays className="h-4 w-4 shrink-0 text-primary" />
            <span>{formatDateDDMMYYYY(today)}</span>
            <span className="text-muted-foreground">•</span>
            <span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {data.presentCount}
              </span>{" "}
              {t.dashboard.todayBannerSuffix}
            </span>
          </div>
        }
      />

      {/* Four Equal-Sized KPI Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.title} to={card.to} className="group block h-full">
              <Card className="h-full glass-card-interactive flex flex-col justify-between">
                <CardContent className="flex h-full flex-col justify-between p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-muted-foreground">
                        {card.title}
                      </p>
                      <p className="mt-2 text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
                        {card.value}
                      </p>
                    </div>
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${card.iconClass}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                  </div>
                  <p className="mt-4 truncate text-xs font-medium text-muted-foreground">
                    {card.hint}
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader className="pb-3 pt-5">
          <CardTitle className="text-base font-bold">
            {t.dashboard.quickActions}
          </CardTitle>
        </CardHeader>
        <CardContent className="pb-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Button
              className="h-12 w-full justify-center gap-2.5 text-sm font-semibold"
              onClick={() => setAddEmpOpen(true)}
            >
              <UserPlus className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.dashboard.addEmployee}</span>
            </Button>
            <Button
              variant="success"
              className="h-12 w-full justify-center gap-2.5 text-sm font-semibold"
              onClick={() => setMarkAttOpen(true)}
            >
              <CalendarCheck2 className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.dashboard.markAttendance}</span>
            </Button>
            <Button
              variant="outline"
              className="h-12 w-full justify-center gap-2.5 text-sm font-semibold"
              onClick={() => navigate("/biometric")}
            >
              <Fingerprint className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate">{t.dashboard.manageBiometric}</span>
            </Button>
            <Button
              variant="outline"
              className="h-12 w-full justify-center gap-2.5 text-sm font-semibold"
              onClick={() => navigate("/reports")}
            >
              <BarChart3 className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate">{t.dashboard.viewReports}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Main Section: Department Attendance Chart & Biometric Device Status */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[13fr_7fr]">
        <Card className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base font-bold">
              {t.dashboard.attendanceSummaryChart}
            </CardTitle>
            <Link
              to="/attendance"
              className="text-xs font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="flex-1">
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.deptData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 8 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={
                      theme === "dark"
                        ? "rgba(148,163,184,0.14)"
                        : "rgba(148,163,184,0.28)"
                    }
                  />
                  <XAxis
                    dataKey="dept"
                    tick={{
                      fill: theme === "dark" ? "#cbd5e1" : "#475569",
                      fontSize: 12,
                    }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    angle={-12}
                    textAnchor="end"
                    height={54}
                  />
                  <YAxis
                    tick={{
                      fill: theme === "dark" ? "#cbd5e1" : "#475569",
                      fontSize: 12,
                    }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor:
                        theme === "dark"
                          ? "rgba(15, 23, 42, 0.92)"
                          : "rgba(255, 255, 255, 0.95)",
                      borderColor:
                        theme === "dark"
                          ? "rgba(255, 255, 255, 0.12)"
                          : "rgba(203, 213, 225, 0.8)",
                      borderRadius: "12px",
                      color: theme === "dark" ? "#f8fafc" : "#0f172a",
                      boxShadow: "0 10px 25px rgba(0,0,0,0.15)",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "6px" }} />
                  <Bar
                    dataKey="present"
                    name={t.dashboard.presentLabel}
                    fill="#3b82f6"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                  <Bar
                    dataKey="absentOrLeave"
                    name={t.dashboard.absentLabel}
                    fill="#f59e0b"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Biometric Device Status */}
        <Card className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Fingerprint className="h-4 w-4 shrink-0 text-primary" />
              <span className="truncate">
                {t.dashboard.biometricDeviceStatus}
              </span>
            </CardTitle>
            <Link
              to="/biometric"
              className="shrink-0 text-xs font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {data.devices.map((dev) => (
              <div
                key={dev.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-white/50 dark:bg-white/[0.03] p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">
                    {dev.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {dev.model} • {dev.ipAddress}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    {formatDateTimeDDMMYYYY(dev.lastSync)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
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
        <Card className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <CalendarCheck2 className="h-4 w-4 shrink-0 text-primary" />
              <span>{t.dashboard.recentActivityTitle}</span>
            </CardTitle>
            <Link
              to="/attendance"
              className="text-xs font-semibold text-primary hover:underline"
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
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-white/50 dark:bg-white/[0.03] p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <EmployeeAvatar
                        name={employee.fullName}
                        photo={employee.photo}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <Link
                          to={`/employees/${employee.id}`}
                          className="block truncate text-sm font-bold text-foreground hover:text-primary transition-colors"
                        >
                          {employee.fullName}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {translateDept(employee.department)} •{" "}
                          {t.dashboard.checkedInAt} {record.checkIn || "—"}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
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
        <Card className="flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <UserX className="h-4 w-4 shrink-0 text-rose-500" />
              <span>{t.dashboard.absentEmployees}</span>
            </CardTitle>
            <Link
              to="/attendance"
              className="text-xs font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {data.absentList.length === 0 ? (
              <div className="flex items-center justify-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-5 text-emerald-700 dark:text-emerald-300">
                <CalendarCheck className="h-5 w-5 shrink-0" />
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
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/5 p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <EmployeeAvatar
                          name={employee.fullName}
                          photo={employee.photo}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-foreground">
                            {employee.fullName} ({employee.id})
                          </p>
                          <p className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Phone className="h-3 w-3" />
                            {employee.phone}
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
                      className="flex items-center justify-between rounded-xl border border-border/50 bg-white/40 dark:bg-white/[0.02] px-3 py-2 text-sm"
                    >
                      <span className="font-medium">
                        {language === "ta" ? hol.nameTa : hol.name}
                      </span>
                      <span className="text-xs font-semibold text-primary">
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

      {/* Quick Action Modals */}
      <EmployeeFormModal
        open={addEmpOpen}
        onOpenChange={setAddEmpOpen}
        onSaved={() => setRefreshTick((v) => v + 1)}
      />

      <AttendanceFormModal
        open={markAttOpen}
        onOpenChange={setMarkAttOpen}
        employees={data.employees}
        initialDate={today}
        onSaved={() => setRefreshTick((v) => v + 1)}
      />
    </div>
  );
};
