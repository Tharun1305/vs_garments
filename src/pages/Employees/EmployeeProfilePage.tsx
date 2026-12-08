import React, { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  Fingerprint,
  IndianRupee,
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
import { EmployeeFormModal } from "@/components/forms/EmployeeFormModal";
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
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { payrollService } from "@/services/payrollService";
import {
  formatCurrencyINR,
  formatDateDDMMYYYY,
  getMonthName,
} from "@/utils/dateFormatter";

export const EmployeeProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { language, t, translateDept, translateDesignation } = useLanguage();
  const [refreshTick, setRefreshTick] = useState(0);
  const [editOpen, setEditOpen] = useState(false);

  const profileData = useMemo(() => {
    void refreshTick;
    if (!id) return null;
    const employee = employeeService.getById(id);
    if (!employee) return null;
    const attendanceHistory = attendanceService.getByEmployee(employee.id);
    const salaryHistory = payrollService.getEmployeeSalaryHistory(employee.id);
    return { employee, attendanceHistory, salaryHistory };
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

  const { employee, attendanceHistory, salaryHistory } = profileData;

  const presentCount = attendanceHistory.filter(
    (a) => a.status === "Present"
  ).length;
  const halfDayCount = attendanceHistory.filter(
    (a) => a.status === "Half Day"
  ).length;
  const absentCount = attendanceHistory.filter(
    (a) => a.status === "Absent"
  ).length;
  const leaveCount = attendanceHistory.filter(
    (a) => a.status === "Paid Leave" || a.status === "Unpaid Leave"
  ).length;

  return (
    <div className="space-y-6">
      {/* Back + Edit */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" asChild>
          <Link to="/employees">
            <ArrowLeft className="h-4 w-4" />
            {t.employees.profile.backToList}
          </Link>
        </Button>
        <Button onClick={() => setEditOpen(true)}>
          <Pencil className="h-4 w-4" />
          {t.employees.editEmployee}
        </Button>
      </div>

      {/* Employee Profile Header Card */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 sm:gap-5">
              <EmployeeAvatar
                name={employee.fullName}
                photo={employee.photo}
                size="lg"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-bold text-foreground">
                    {employee.fullName}
                  </h1>
                  <Badge variant="default">{employee.id}</Badge>
                  <EmployeeStatusBadge status={employee.status} />
                </div>
                <p className="mt-1 text-base font-medium text-muted-foreground">
                  {translateDesignation(employee.designation)} •{" "}
                  {translateDept(employee.department)}
                </p>
                <div className="mt-2 flex flex-wrap gap-4 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-4 w-4 text-primary" />
                    {employee.phone}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Fingerprint className="h-4 w-4 text-primary" />
                    {employee.biometricId}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border bg-muted/40 px-5 py-3 text-left sm:text-right">
              <p className="text-sm text-muted-foreground">
                {t.employees.table.salary}
              </p>
              <p className="text-2xl font-extrabold text-primary">
                {formatCurrencyINR(employee.monthlySalary)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs: Personal, Job, Attendance History, Salary History */}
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
          <TabsTrigger value="salary">
            <IndianRupee className="h-4 w-4" />
            {t.employees.profile.salaryHistory}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="personal">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t.employees.profile.personalDetails}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between border-b pb-3">
                  <span className="text-muted-foreground">
                    {t.employees.table.employeeId}
                  </span>
                  <span className="font-semibold">{employee.id}</span>
                </div>
                <div className="flex justify-between border-b pb-3">
                  <span className="text-muted-foreground">
                    {t.employees.profile.phone}
                  </span>
                  <span className="font-semibold">{employee.phone}</span>
                </div>
                <div className="flex justify-between border-b pb-3">
                  <span className="text-muted-foreground">
                    {t.employees.profile.biometricId}
                  </span>
                  <span className="font-semibold">{employee.biometricId}</span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground shrink-0">
                    <MapPin className="h-4 w-4" />
                    {t.employees.profile.address}
                  </span>
                  <span className="text-right font-medium">
                    {employee.address}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t.employees.profile.leaveBalances}</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl border bg-blue-50/70 p-4 text-center dark:bg-blue-950/30">
                  <p className="text-sm font-medium text-muted-foreground">
                    {t.employees.profile.casualLeave}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-blue-700 dark:text-blue-300">
                    {employee.leaveBalance.casual}
                  </p>
                </div>
                <div className="rounded-2xl border bg-emerald-50/70 p-4 text-center dark:bg-emerald-950/30">
                  <p className="text-sm font-medium text-muted-foreground">
                    {t.employees.profile.sickLeave}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                    {employee.leaveBalance.sick}
                  </p>
                </div>
                <div className="rounded-2xl border bg-indigo-50/70 p-4 text-center dark:bg-indigo-950/30">
                  <p className="text-sm font-medium text-muted-foreground">
                    {t.employees.profile.earnedLeave}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-indigo-700 dark:text-indigo-300">
                    {employee.leaveBalance.earned}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="job">
          <Card>
            <CardHeader>
              <CardTitle>{t.employees.profile.jobDetails}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border p-4">
                <p className="text-sm text-muted-foreground">
                  {t.employees.table.department}
                </p>
                <p className="mt-1 text-lg font-bold">
                  {translateDept(employee.department)}
                </p>
              </div>
              <div className="rounded-xl border p-4">
                <p className="text-sm text-muted-foreground">
                  {t.employees.table.designation}
                </p>
                <p className="mt-1 text-lg font-bold">
                  {translateDesignation(employee.designation)}
                </p>
              </div>
              <div className="rounded-xl border p-4">
                <p className="text-sm text-muted-foreground">
                  {t.employees.profile.joiningDate}
                </p>
                <p className="mt-1 text-lg font-bold">
                  {formatDateDDMMYYYY(employee.joiningDate)}
                </p>
              </div>
              <div className="rounded-xl border p-4">
                <p className="text-sm text-muted-foreground">
                  {t.employees.profile.shift}
                </p>
                <p className="mt-1 text-lg font-bold">
                  {employee.shift || "General Shift (09:00 - 18:00)"}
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
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-emerald-50 p-3 text-center dark:bg-emerald-950/30">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t.attendance.summary.present}
                  </p>
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
                    {presentCount}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3 text-center dark:bg-amber-950/30">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t.attendance.summary.halfDay}
                  </p>
                  <p className="text-xl font-bold text-amber-700 dark:text-amber-300">
                    {halfDayCount}
                  </p>
                </div>
                <div className="rounded-xl bg-red-50 p-3 text-center dark:bg-red-950/30">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t.attendance.summary.absent}
                  </p>
                  <p className="text-xl font-bold text-red-700 dark:text-red-300">
                    {absentCount}
                  </p>
                </div>
                <div className="rounded-xl bg-blue-50 p-3 text-center dark:bg-blue-950/30">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t.dashboard.onLeave}
                  </p>
                  <p className="text-xl font-bold text-blue-700 dark:text-blue-300">
                    {leaveCount}
                  </p>
                </div>
              </div>

              {attendanceHistory.length === 0 ? (
                <EmptyState
                  title={t.employees.profile.noAttendanceHistory}
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.attendance.form.date}</TableHead>
                      <TableHead>{t.attendance.table.checkIn}</TableHead>
                      <TableHead>{t.attendance.table.checkOut}</TableHead>
                      <TableHead>{t.attendance.table.workingHours}</TableHead>
                      <TableHead>{t.attendance.table.overtime}</TableHead>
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
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="salary">
          <Card>
            <CardHeader>
              <CardTitle>{t.employees.profile.salaryHistory}</CardTitle>
            </CardHeader>
            <CardContent>
              {salaryHistory.length === 0 ? (
                <EmptyState title={t.employees.profile.noSalaryHistory} />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.payroll.history.monthYear}</TableHead>
                      <TableHead>{t.payroll.table.monthlySalary}</TableHead>
                      <TableHead>{t.payroll.table.presentDays}</TableHead>
                      <TableHead>{t.payroll.table.overtime}</TableHead>
                      <TableHead>{t.payroll.table.deductions}</TableHead>
                      <TableHead>{t.payroll.table.netSalary}</TableHead>
                      <TableHead>{t.employees.table.status}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {salaryHistory.map((pay) => (
                      <TableRow key={pay.id}>
                        <TableCell className="font-semibold">
                          {getMonthName(pay.month, language)} {pay.year}
                        </TableCell>
                        <TableCell>
                          {formatCurrencyINR(pay.monthlySalary)}
                        </TableCell>
                        <TableCell>
                          {pay.presentDays} / {pay.workingDays}
                        </TableCell>
                        <TableCell>
                          {formatCurrencyINR(pay.overtimeAmount)}
                        </TableCell>
                        <TableCell>
                          {formatCurrencyINR(
                            pay.deductions +
                              pay.advanceSalary +
                              pay.absentDeduction
                          )}
                        </TableCell>
                        <TableCell className="font-bold text-primary">
                          {formatCurrencyINR(pay.netSalary)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              pay.status === "Approved" ? "success" : "warning"
                            }
                          >
                            {pay.status === "Approved"
                              ? t.payroll.approvedBadge
                              : t.payroll.draftBadge}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <EmployeeFormModal
        open={editOpen}
        onOpenChange={setEditOpen}
        employee={employee}
        onSaved={() => setRefreshTick((v) => v + 1)}
      />
    </div>
  );
};

