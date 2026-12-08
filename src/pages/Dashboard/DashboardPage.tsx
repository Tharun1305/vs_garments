import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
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
  IndianRupee,
  Phone,
  RefreshCw,
  UserCheck,
  UserMinus,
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
import { payrollService } from "@/services/payrollService";
import { settingsService } from "@/services/settingsService";
import {
  formatCurrencyINR,
  formatDateDDMMYYYY,
  formatDateTimeDDMMYYYY,
  getTodayISO,
} from "@/utils/dateFormatter";
import { calculateEmployeePayroll } from "@/utils/salaryCalculator";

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
    const allAttendance = attendanceService.getAll();
    const devices = biometricService.getDevices();
    const holidays = attendanceService.getUpcomingHolidays();
    const settings = settingsService.get();

    const presentRecords = todayAttendance.filter(
      (r) => r.status === "Present" || r.status === "Half Day"
    );
    const absentRecords = todayAttendance.filter((r) => r.status === "Absent");
    const leaveRecords = todayAttendance.filter(
      (r) => r.status === "Paid Leave" || r.status === "Unpaid Leave"
    );

    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();
    const existingPayroll = payrollService.getRunByMonthYear(
      currentMonth,
      currentYear
    );

    const estimatedMonthlyPayroll = existingPayroll
      ? existingPayroll.totalNetSalary
      : activeEmployees.reduce(
          (sum, emp) =>
            sum +
            calculateEmployeePayroll({
              employee: emp,
              month: currentMonth,
              year: currentYear,
              attendanceRecords: allAttendance,
              settings,
            }).netSalary,
          0
        );

    const empMap = new Map(employees.map((e) => [e.id, e]));

    // Department chart data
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
      todayAttendance,
      presentCount: presentRecords.length,
      absentCount: absentRecords.length,
      leaveCount: leaveRecords.length,
      estimatedMonthlyPayroll,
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
      color: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
      to: "/employees",
    },
    {
      title: t.dashboard.presentToday,
      value: String(data.presentCount),
      hint: `${t.dashboard.todayBannerPrefix} ${data.presentCount} ${t.dashboard.todayBannerSuffix}`,
      icon: UserCheck,
      color:
        "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
      to: "/attendance",
    },
    {
      title: t.dashboard.absentToday,
      value: String(data.absentCount),
      hint: formatDateDDMMYYYY(today),
      icon: UserX,
      color: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
      to: "/attendance",
    },
    {
      title: t.dashboard.onLeave,
      value: String(data.leaveCount),
      hint: formatDateDDMMYYYY(today),
      icon: UserMinus,
      color:
        "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
      to: "/leave",
    },
    {
      title: t.dashboard.monthlyPayroll,
      value: formatCurrencyINR(data.estimatedMonthlyPayroll),
      hint: t.dashboard.payrollHint,
      icon: IndianRupee,
      color:
        "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
      to: "/payroll",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.dashboard.title}
        subtitle={t.dashboard.subtitle}
        actions={
          <div className="inline-flex items-center gap-2 rounded-xl border bg-card px-4 py-2 text-base font-semibold text-foreground shadow-sm">
            <CalendarDays className="h-5 w-5 text-primary" />
            <span>
              {t.dashboard.todayBannerPrefix}{" "}
              <span className="text-emerald-600 dark:text-emerald-400">
                {data.presentCount}
              </span>{" "}
              {t.dashboard.todayBannerSuffix}
            </span>
          </div>
        }
      />

      {/* Five Large Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.title} to={card.to} className="group block">
              <Card className="h-full transition-all hover:border-primary/50 hover:shadow-md">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-muted-foreground">
                        {card.title}
                      </p>
                      <p className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                        {card.value}
                      </p>
                    </div>
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${card.color}`}
                    >
                      <Icon className="h-6 w-6" />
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

      {/* Quick Action Buttons */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">{t.dashboard.quickActions}</CardTitle>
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
              variant="success"
              className="w-full justify-start"
              onClick={() => setMarkAttOpen(true)}
            >
              <CalendarCheck2 className="h-5 w-5" />
              {t.dashboard.markAttendance}
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="w-full justify-start border-indigo-200 bg-indigo-50/70 text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200 dark:hover:bg-indigo-900/60"
              onClick={() => navigate("/payroll?action=generate")}
            >
              <IndianRupee className="h-5 w-5" />
              {t.dashboard.generatePayroll}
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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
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
                  margin={{ top: 10, right: 16, left: -10, bottom: 10 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={theme === "dark" ? "#334155" : "#e2e8f0"}
                  />
                  <XAxis
                    dataKey="dept"
                    tick={{
                      fill: theme === "dark" ? "#cbd5e1" : "#334155",
                      fontSize: 12,
                    }}
                    interval={0}
                    angle={-12}
                    textAnchor="end"
                    height={55}
                  />
                  <YAxis
                    tick={{
                      fill: theme === "dark" ? "#cbd5e1" : "#334155",
                      fontSize: 12,
                    }}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme === "dark" ? "#1e293b" : "#ffffff",
                      borderColor: theme === "dark" ? "#334155" : "#cbd5e1",
                      borderRadius: "12px",
                      color: theme === "dark" ? "#f8fafc" : "#0f172a",
                    }}
                  />
                  <Bar
                    dataKey="present"
                    name={t.dashboard.presentLabel}
                    fill="#2563eb"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="absentOrLeave"
                    name={t.dashboard.leaveLabel}
                    fill="#f59e0b"
                    radius={[6, 6, 0, 0]}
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
          <CardContent className="space-y-3">
            {data.devices.map((dev) => (
              <div
                key={dev.id}
                className="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">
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

      {/* Bottom 3-Column Row: Today's Attendance, Absent Employees, Recent Employees + Upcoming Holidays */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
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
          <CardContent className="space-y-3">
            {data.recentCheckins.map(({ record, employee }) =>
              employee ? (
                <div
                  key={record.id}
                  className="flex items-center justify-between gap-2 rounded-xl border p-3"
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
                        className="block truncate text-sm font-bold hover:text-primary"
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
              <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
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
                    className="flex items-center justify-between gap-2 rounded-xl border border-red-200/70 bg-red-50/40 p-3 dark:border-red-900/50 dark:bg-red-950/20"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <EmployeeAvatar
                        name={employee.fullName}
                        photo={employee.photo}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">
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

            {/* Upcoming Holidays Mini Card */}
            <div className="pt-3 border-t">
              <h4 className="mb-2.5 text-base font-bold text-foreground">
                {t.dashboard.upcomingHolidays}
              </h4>
              {data.holidays.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t.dashboard.noHolidays}
                </p>
              ) : (
                <div className="space-y-2">
                  {data.holidays.map((hol) => (
                    <div
                      key={hol.id}
                      className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2 text-sm"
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
          <CardContent className="space-y-3">
            {data.recentEmployees.map((emp) => (
              <Link
                key={emp.id}
                to={`/employees/${emp.id}`}
                className="flex items-center justify-between gap-3 rounded-xl border p-3 hover:bg-accent/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <EmployeeAvatar
                    name={emp.fullName}
                    photo={emp.photo}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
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

