import React, { Suspense, lazy, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  Fingerprint,
  MapPin,
  Pencil,
  Phone,
  User,
} from "lucide-react";
import { EmployeeAvatar } from "@/components/common/EmployeeAvatar";
import { EmptyState } from "@/components/common/EmptyState";
import {
  AttendanceSourceBadge,
  AttendanceStatusBadge,
  EmployeeStatusBadge,
} from "@/components/common/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/hooks/useLanguage";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { formatCurrencyINR, formatDateDDMMYYYY } from "@/utils/dateFormatter";

const EmployeeFormModal = lazy(() =>
  import("@/components/forms/EmployeeFormModal").then((m) => ({
    default: m.EmployeeFormModal,
  }))
);

export const EmployeeProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { t, translateName, translateAddress } = useLanguage();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [refreshTick, setRefreshTick] = useState(0);
  const [editOpen, setEditOpen] = useState(false);

  const profileData = useMemo(() => {
    void refreshTick;
    if (!id) return null;
    const employee = employeeService.getById(id);
    if (!employee) return null;
    const attendanceHistory = attendanceService.getByEmployee(employee.id);
    return { employee, attendanceHistory };
  }, [id, refreshTick]);

  if (!profileData) {
    return (
      <div className="space-y-4">
        <Button variant="outline" asChild>
          <Link to="/employees">
            <ArrowLeft className="h-4 w-4" />
            {t.employees.profile.backToList}
          </Link>
        </Button>
        <EmptyState title={t.app.noData} />
      </div>
    );
  }

  const { employee, attendanceHistory } = profileData;

  const presentCount = attendanceHistory.filter(
    (a) => a.status === "Present"
  ).length;
  const halfDayCount = attendanceHistory.filter(
    (a) => a.status === "Half Day"
  ).length;
  const absentCount = attendanceHistory.filter(
    (a) => a.status === "Absent"
  ).length;
  const shift1Count = attendanceHistory.filter(
    (a) => a.shiftBreakdown === "Shift 1"
  ).length;
  const shift2Count = attendanceHistory.filter(
    (a) => a.shiftBreakdown === "Shift 2"
  ).length;
  const bothShiftsCount = attendanceHistory.filter(
    (a) => a.shiftBreakdown === "Both"
  ).length;
  const totalEarnedWage = employee.attendanceOnly
    ? 0
    : attendanceHistory.reduce((sum, a) => sum + (a.dailyWage || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" size="sm" className="min-h-[40px] px-3" asChild>
          <Link to="/employees">
            <ArrowLeft className="h-4 w-4 shrink-0" />
            {t.employees.profile.backToList}
          </Link>
        </Button>
        <Button size="sm" className="min-h-[40px] px-3.5" onClick={() => setEditOpen(true)}>
          <Pencil className="h-4 w-4 shrink-0" />
          {t.employees.editEmployee}
        </Button>
      </div>

      {/* Employee Profile Header Card */}
      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5 sm:gap-5">
              <EmployeeAvatar
                name={employee.fullName}
                photo={employee.photo}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="break-words text-lg sm:text-xl font-semibold leading-snug text-foreground">
                    {translateName(employee.fullName, employee.fullNameTa)}
                  </h1>
                  <Badge variant="default">{employee.id}</Badge>
                  <EmployeeStatusBadge status={employee.status} />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs sm:text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span>{employee.phone}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Fingerprint className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="break-all">{employee.biometricId}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/40 px-4 py-2.5 text-left sm:text-right">
              <p className="text-xs text-muted-foreground">
                {t.employees.profile.totalEarnedWage}
              </p>
              <p className="text-lg sm:text-xl font-bold text-[#3478F6] tabular-nums">
                {formatCurrencyINR(totalEarnedWage)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs: Personal, Job, Attendance History */}
      <Tabs defaultValue="personal">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="personal">
            <User className="h-4 w-4" />
            {t.employees.profile.personalDetails}
          </TabsTrigger>
          <TabsTrigger value="job">
            <Briefcase className="h-4 w-4" />
            {t.employees.profile.jobDetails}
          </TabsTrigger>
          <TabsTrigger value="attendance">
            <Calendar className="h-4 w-4" />
            {t.employees.profile.attendanceHistory}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="personal">
          <Card>
            <CardHeader>
              <CardTitle>{t.employees.profile.personalDetails}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b pb-3">
                <span className="text-muted-foreground">
                  {t.employees.table.employeeId}
                </span>
                <span className="font-semibold break-words">{employee.id}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b pb-3">
                <span className="text-muted-foreground">
                  {t.employees.profile.phone}
                </span>
                <span className="font-semibold break-words">{employee.phone}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b pb-3">
                <span className="text-muted-foreground">
                  {t.employees.profile.biometricId}
                </span>
                <span className="font-semibold break-words">{employee.biometricId}</span>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground shrink-0">
                  <MapPin className="h-4 w-4" />
                  {t.employees.profile.address}
                </span>
                <span className="text-left sm:text-right font-medium break-words min-w-0">
                  {translateAddress(employee.address)}
                </span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="job">
          <Card>
            <CardHeader>
              <CardTitle>{t.employees.profile.jobDetails}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border p-3.5">
                <p className="text-xs text-muted-foreground">
                  {t.employees.profile.joiningDate}
                </p>
                <p className="mt-1 text-sm sm:text-base font-semibold">
                  {formatDateDDMMYYYY(employee.joiningDate)}
                </p>
              </div>
              <div className="rounded-lg border border-border p-3.5">
                <p className="text-xs text-muted-foreground">
                  {t.employees.profile.shift}
                </p>
                <p className="mt-1 text-sm sm:text-base font-semibold">
                  {employee.shift &&
                  employee.shift !== "General Shift (09:00 - 18:00)"
                    ? employee.shift
                    : t.settings.working.defaultShift}
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendance">
          <Card>
            <CardHeader>
              <CardTitle>{t.employees.profile.attendanceHistory}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
                <div className="min-w-0 rounded-lg border border-border bg-muted/40 p-2.5 sm:p-3 text-center">
                  <p className="break-words text-[11px] sm:text-xs font-medium text-muted-foreground">
                    {t.attendance.summary.present}
                  </p>
                  <p className="text-lg sm:text-xl font-bold text-emerald-600 dark:text-emerald-400">
                    {presentCount}
                  </p>
                </div>
                <div className="min-w-0 rounded-lg border border-border bg-muted/40 p-2.5 sm:p-3 text-center">
                  <p className="break-words text-[11px] sm:text-xs font-medium text-muted-foreground">
                    {t.attendance.summary.halfDay}
                  </p>
                  <p className="text-lg sm:text-xl font-bold text-amber-600 dark:text-amber-400">
                    {halfDayCount}
                  </p>
                </div>
                <div className="min-w-0 rounded-lg border border-border bg-muted/40 p-2.5 sm:p-3 text-center">
                  <p className="break-words text-[11px] sm:text-xs font-medium text-muted-foreground">
                    {t.attendance.summary.absent}
                  </p>
                  <p className="text-lg sm:text-xl font-bold text-red-600 dark:text-red-400">
                    {absentCount}
                  </p>
                </div>
                <div className="min-w-0 rounded-lg border border-border bg-muted/40 p-2.5 sm:p-3 text-center">
                  <p className="break-words text-[11px] sm:text-xs font-medium text-muted-foreground">
                    {t.employees.profile.shift1Days}
                  </p>
                  <p className="text-lg sm:text-xl font-bold text-foreground">
                    {shift1Count}
                  </p>
                </div>
                <div className="min-w-0 rounded-lg border border-border bg-muted/40 p-2.5 sm:p-3 text-center">
                  <p className="break-words text-[11px] sm:text-xs font-medium text-muted-foreground">
                    {t.employees.profile.shift2Days}
                  </p>
                  <p className="text-lg sm:text-xl font-bold text-foreground">
                    {shift2Count}
                  </p>
                </div>
                <div className="min-w-0 rounded-lg border border-border bg-muted/40 p-2.5 sm:p-3 text-center">
                  <p className="break-words text-[11px] sm:text-xs font-medium text-muted-foreground">
                    {t.employees.profile.bothShiftsDays}
                  </p>
                  <p className="text-lg sm:text-xl font-bold text-[#3478F6]">
                    {bothShiftsCount}
                  </p>
                </div>
              </div>

              {attendanceHistory.length === 0 ? (
                <EmptyState title={t.employees.profile.noAttendanceHistory} />
              ) : isDesktop ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.attendance.form.date}</TableHead>
                      <TableHead>{t.attendance.table.checkIn}</TableHead>
                      <TableHead>{t.attendance.table.checkOut}</TableHead>
                      <TableHead>{t.attendance.table.workingHours}</TableHead>
                      <TableHead>{t.attendance.table.shiftWage}</TableHead>
                      <TableHead>{t.attendance.table.status}</TableHead>
                      <TableHead>{t.attendance.table.source}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendanceHistory.map((rec) => (
                      <TableRow key={rec.id}>
                        <TableCell className="font-semibold">
                          {formatDateDDMMYYYY(rec.date)}
                        </TableCell>
                        <TableCell>{rec.checkIn || "-"}</TableCell>
                        <TableCell>{rec.checkOut || "-"}</TableCell>
                        <TableCell>
                          {rec.workingHours} {t.app.hrs}
                        </TableCell>
                        <TableCell className="font-semibold text-[#3478F6]">
                          {t.attendance.shifts[rec.shiftBreakdown || "None"]} •{" "}
                          {formatCurrencyINR(rec.dailyWage || 0)}
                        </TableCell>
                        <TableCell>
                          <AttendanceStatusBadge status={rec.status} />
                        </TableCell>
                        <TableCell>
                          <AttendanceSourceBadge source={rec.source} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                /* Mobile Attendance History Cards */
                <div className="space-y-2.5">
                  {attendanceHistory.map((rec) => (
                    <div
                      key={rec.id}
                      className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-foreground">
                          {formatDateDDMMYYYY(rec.date)}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AttendanceStatusBadge status={rec.status} />
                          <AttendanceSourceBadge source={rec.source} />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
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
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {editOpen && (
        <Suspense fallback={null}>
          <EmployeeFormModal
            open={editOpen}
            onOpenChange={setEditOpen}
            employee={employee}
            onSaved={() => setRefreshTick((v) => v + 1)}
          />
        </Suspense>
      )}
    </div>
  );
};
