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
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Fingerprint,
  Phone,
  RefreshCw,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import { EmployeeAvatar } from "@/components/common/EmployeeAvatar";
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
  formatCurrencyINR,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  getTodayISO,
} from "@/utils/dateFormatter";

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const DashboardPage: React.FC = () => {
  const { language, t, translateDept, translateWeekday, formatText } =
    useLanguage();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [refreshTick, setRefreshTick] = useState(0);
  const [addEmpOpen, setAddEmpOpen] = useState(false);
  const [markAttOpen, setMarkAttOpen] = useState(false);
  const [syncingDeviceId, setSyncingDeviceId] = useState<string | null>(null);

  const today = getTodayISO();
  const weekdayLabel = translateWeekday(
    WEEKDAY_NAMES[new Date().getDay()] || "Monday"
  );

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

    const attendancePercent =
      activeEmployees.length > 0
        ? Math.round((presentRecords.length / activeEmployees.length) * 100)
        : 0;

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
      settings,
      employees,
      activeEmployees,
      presentCount: presentRecords.length,
      absentCount: absentRecords.length,
      attendancePercent,
      connectedDevicesCount,
      totalDevicesCount: devices.length,
      absentList: absentRecords
        .map((r) => ({ record: r, employee: empMap.get(r.employeeId) }))
        .filter((x) => Boolean(x.employee)),
      recentCheckins: presentRecords
        .slice(0, 6)
        .map((r) => ({ record: r, employee: empMap.get(r.employeeId) }))
        .filter((x) => Boolean(x.employee)),
      recentEmployees: employees.slice(0, 5),
      devices,
      holidays: holidays.slice(0, 4),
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
      notes: "Marked present from Admin Dashboard",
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
      color: "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400",
      to: "/employees",
    },
    {
      title: t.dashboard.presentToday,
      value: String(data.presentCount),
      hint: `${data.attendancePercent}% ${t.dashboard.attendanceRate}`,
      icon: UserCheck,
      color:
        "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
      to: "/attendance",
    },
    {
      title: t.dashboard.absentToday,
      value: String(data.absentCount),
      hint: formatDateDDMMYYYY(today),
      icon: UserX,
      color: "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400",
      to: "/attendance",
    },
    {
      title: t.dashboard.biometricOnline,
      value: `${data.connectedDevicesCount} / ${data.totalDevicesCount}`,
      hint: t.dashboard.biometricHint,
      icon: Fingerprint,
      color:
        "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400",
      to: "/biometric",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Header & Today Date */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {t.dashboard.welcomeBack} {data.settings.app.adminName}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground sm:text-[15px]">
            {t.dashboard.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-lg border bg-background px-3.5 py-2 text-sm font-medium text-foreground">
            <CalendarDays className="h-4 w-4 text-primary" />
            <span>
              {weekdayLabel}, {formatDateDDMMYYYY(today)}
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300">
            <span>
              {t.dashboard.todayBannerPrefix} {data.presentCount}{" "}
              {t.dashboard.todayBannerSuffix}
            </span>
          </div>
        </div>
      </div>

      {/* Four Clean Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.title} to={card.to} className="group block">
              <Card className="h-full hover:-translate-y-0.5 hover:border-blue-300/80 hover:shadow-md dark:hover:border-blue-700/80">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-muted-foreground">
                        {card.title}
                      </p>
                      <p className="mt-2 text-3xl font-bold tracking-tight text-foreground">
                        {card.value}
                      </p>
                    </div>
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${card.color}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                  </div>
                  <p className="mt-3 truncate text-xs font-medium text-muted-foreground">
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
        <CardHeader className="pb-3">
          <CardTitle>{t.dashboard.quickActions}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Button
              size="lg"
              className="w-full justify-start"
              onClick={() => setAddEmpOpen(true)}
            >
              <UserPlus className="h-5 w-5" />
              {t.dashboard.addEmployee}
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="w-full justify-start"
              onClick={() => setMarkAttOpen(true)}
            >
              <CalendarCheck2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              {t.dashboard.markAttendance}
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="w-full justify-start"
              onClick={() => navigate("/biometric")}
            >
              <Fingerprint className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              {t.dashboard.manageBiometric}
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="w-full justify-start"
              onClick={() => navigate("/reports")}
            >
              <BarChart3 className="h-5 w-5 text-primary" />
              {t.dashboard.viewReports}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Main Content Grid: Chart + Biometric Devices */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle>{t.dashboard.attendanceSummaryChart}</CardTitle>
            <Link
              to="/attendance"
              className="text-sm font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent>
            <div className="h-[290px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.deptData}
                  margin={{ top: 10, right: 16, left: -12, bottom: 16 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={theme === "dark" ? "#334155" : "#e2e8f0"}
                  />
                  <XAxis
                    dataKey="dept"
                    tick={{
                      fill: theme === "dark" ? "#cbd5e1" : "#475569",
                      fontSize: 12,
                    }}
                    interval={0}
                    angle={-10}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis
                    tick={{
                      fill: theme === "dark" ? "#cbd5e1" : "#475569",
                      fontSize: 12,
                    }}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme === "dark" ? "#1e293b" : "#ffffff",
                      borderColor: theme === "dark" ? "#334155" : "#cbd5e1",
                      borderRadius: "10px",
                      color: theme === "dark" ? "#f8fafc" : "#0f172a",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "13px" }} />
                  <Bar
                    dataKey="present"
                    name={t.dashboard.presentLabel}
                    fill="#2563eb"
                    radius={[5, 5, 0, 0]}
                    barSize={24}
                  />
                  <Bar
                    dataKey="absentOrLeave"
                    name={t.dashboard.absentLabel}
                    fill="#f59e0b"
                    radius={[5, 5, 0, 0]}
                    barSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Biometric Device Status */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="flex items-center gap-2">
              <Fingerprint className="h-5 w-5 text-primary" />
              {t.dashboard.biometricDeviceStatus}
            </CardTitle>
            <Link
              to="/biometric"
              className="text-sm font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.devices.map((dev) => (
              <div
                key={dev.id}
                className="flex items-center justify-between gap-3 rounded-lg border bg-muted/25 p-3 hover:bg-muted/45 transition-colors"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {dev.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {dev.model} • {dev.ipAddress}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTimeDDMMYYYY(dev.lastSync)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <DeviceStatusBadge status={dev.status} />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={syncingDeviceId === dev.id}
                    onClick={() => handleQuickSyncDevice(dev.id)}
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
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

      {/* Bottom 3-Column Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Today's Attendance */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle>{t.dashboard.todaysAttendance}</CardTitle>
            <Link
              to="/attendance"
              className="text-sm font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.recentCheckins.map(({ record, employee }) =>
              employee ? (
                <div
                  key={record.id}
                  className="flex items-center justify-between gap-2 rounded-lg border p-2.5 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <EmployeeAvatar
                      name={employee.fullName}
                      photo={employee.photo}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <Link
                        to={`/employees/${employee.id}`}
                        className="block truncate text-sm font-semibold hover:text-primary"
                      >
                        {employee.fullName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {t.dashboard.checkedInAt} {record.checkIn || "-"}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <AttendanceStatusBadge status={record.status} />
                    <AttendanceSourceBadge source={record.source} />
                  </div>
                </div>
              ) : null
            )}
          </CardContent>
        </Card>

        {/* Absent Employees Today */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle>{t.dashboard.absentEmployees}</CardTitle>
            <Link
              to="/attendance"
              className="text-sm font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.absentList.length === 0 ? (
              <div className="flex items-center gap-3 rounded-lg bg-emerald-50 p-3.5 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <p className="text-sm font-medium">
                  {t.dashboard.noAbsentToday}
                </p>
              </div>
            ) : (
              data.absentList.map(({ record, employee }) =>
                employee ? (
                  <div
                    key={record.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-red-200/70 bg-red-50/40 p-2.5 dark:border-red-900/50 dark:bg-red-950/20"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <EmployeeAvatar
                        name={employee.fullName}
                        photo={employee.photo}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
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
                      onClick={() => handleQuickMarkPresent(employee.id)}
                    >
                      {t.dashboard.markPresentNow}
                    </Button>
                  </div>
                ) : null
              )
            )}

            {/* Upcoming Holidays */}
            <div className="pt-3 border-t">
              <h4 className="mb-2 text-sm font-bold text-foreground">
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
                      className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-sm"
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

        {/* Recent Employees */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle>{t.dashboard.recentEmployees}</CardTitle>
            <Link
              to="/employees"
              className="text-sm font-semibold text-primary hover:underline"
            >
              {t.dashboard.viewAll}
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.recentEmployees.map((emp) => (
              <Link
                key={emp.id}
                to={`/employees/${emp.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border p-2.5 hover:bg-muted/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <EmployeeAvatar
                    name={emp.fullName}
                    photo={emp.photo}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {emp.fullName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {emp.id} • {translateDept(emp.department)}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold text-foreground">
                    {formatCurrencyINR(emp.monthlySalary)}
                  </p>
                  <p className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {formatDateDDMMYYYY(emp.joiningDate)}
                  </p>
                </div>
              </Link>
            ))}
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
