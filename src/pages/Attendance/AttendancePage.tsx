import React, { useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  CheckCheck,
  Clock,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmployeeAvatar } from "@/components/common/EmployeeAvatar";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import {
  AttendanceSourceBadge,
  AttendanceStatusBadge,
} from "@/components/common/StatusBadge";
import { AttendanceFormModal } from "@/components/forms/AttendanceFormModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { settingsService } from "@/services/settingsService";
import type { AttendanceRecord, Employee } from "@/types";
import { cn } from "@/utils/cn";
import {
  formatDateDDMMYYYY,
  getMonthOptions,
  getTodayISO,
} from "@/utils/dateFormatter";

export const AttendancePage: React.FC = () => {
  const { language, t, translateDept, formatText } = useLanguage();
  const { showToast } = useToast();

  const today = getTodayISO();
  const [selectedDate, setSelectedDate] = useState(today);
  const [activeTab, setActiveTab] = useState<"daily" | "calendar">("daily");
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [refreshTick, setRefreshTick] = useState(0);

  // Calendar month/year state
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth() + 1);
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(
    null
  );
  const [defaultEmpId, setDefaultEmpId] = useState<string | undefined>(
    undefined
  );
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);

  const settings = settingsService.get();

  const { employees, activeEmployees, dayRecords, allAttendance } =
    useMemo(() => {
      void refreshTick;
      const allEmps = employeeService.getAll();
      const activeEmps = allEmps.filter((e) => e.status === "Active");
      const records = attendanceService.getByDate(selectedDate);
      const allAtt = attendanceService.getAll();
      return {
        employees: allEmps,
        activeEmployees: activeEmps,
        dayRecords: records,
        allAttendance: allAtt,
      };
    }, [refreshTick, selectedDate]);

  const recordMap = useMemo(() => {
    const m = new Map<string, AttendanceRecord>();
    dayRecords.forEach((r) => m.set(r.employeeId, r));
    return m;
  }, [dayRecords]);

  // Combined view of active employees for the selected date
  const mergedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeEmployees
      .map((emp) => ({
        employee: emp,
        record: recordMap.get(emp.id) || null,
      }))
      .filter(({ employee, record }) => {
        if (deptFilter !== "ALL" && employee.department !== deptFilter) {
          return false;
        }
        if (statusFilter !== "ALL") {
          if (!record || record.status !== statusFilter) return false;
        }
        if (!q) return true;
        return (
          employee.fullName.toLowerCase().includes(q) ||
          employee.id.toLowerCase().includes(q) ||
          employee.biometricId.toLowerCase().includes(q)
        );
      });
  }, [activeEmployees, recordMap, deptFilter, statusFilter, search]);

  const summary = useMemo(() => {
    return {
      present: dayRecords.filter((r) => r.status === "Present").length,
      absent: dayRecords.filter((r) => r.status === "Absent").length,
      halfDay: dayRecords.filter((r) => r.status === "Half Day").length,
      paidLeave: dayRecords.filter((r) => r.status === "Paid Leave").length,
      unpaidLeave: dayRecords.filter((r) => r.status === "Unpaid Leave").length,
      biometric: dayRecords.filter((r) => r.source === "Biometric").length,
      manual: dayRecords.filter((r) => r.source === "Manual").length,
    };
  }, [dayRecords]);

  const unmarkedCount = useMemo(
    () => activeEmployees.filter((e) => !recordMap.has(e.id)).length,
    [activeEmployees, recordMap]
  );

  // Calendar grid generation
  const calendarDays = useMemo(() => {
    const firstDay = new Date(calYear, calMonth - 1, 1);
    const startWeekday = firstDay.getDay(); // 0=Sun
    const daysInMonth = new Date(calYear, calMonth, 0).getDate();
    const cells: Array<{
      dateISO: string | null;
      dayNum: number | null;
      present: number;
      absent: number;
      leave: number;
    }> = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({
        dateISO: null,
        dayNum: null,
        present: 0,
        absent: 0,
        leave: 0,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateISO = `${calYear}-${String(calMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const recs = allAttendance.filter((r) => r.date === dateISO);
      cells.push({
        dateISO,
        dayNum: d,
        present: recs.filter(
          (r) => r.status === "Present" || r.status === "Half Day"
        ).length,
        absent: recs.filter((r) => r.status === "Absent").length,
        leave: recs.filter(
          (r) => r.status === "Paid Leave" || r.status === "Unpaid Leave"
        ).length,
      });
    }

    return cells;
  }, [calMonth, calYear, allAttendance]);

  const openMarkModal = (emp?: Employee, record?: AttendanceRecord | null) => {
    setEditingRecord(record || null);
    setDefaultEmpId(emp?.id);
    setModalOpen(true);
  };

  const handleBulkMarkPresent = () => {
    const count = attendanceService.markRemainingPresent(selectedDate);
    showToast(
      formatText(t.attendance.toast.bulkMarked, { count }),
      "success"
    );
    setBulkConfirmOpen(false);
    setRefreshTick((v) => v + 1);
  };

  const monthOptions = getMonthOptions(language);
  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.attendance.title}
        subtitle={t.attendance.subtitle}
        actions={
          <>
            {unmarkedCount > 0 && (
              <Button
                variant="success"
                size="lg"
                onClick={() => setBulkConfirmOpen(true)}
              >
                <CheckCheck className="h-5 w-5" />
                {t.attendance.quickMarkAllPresent} ({unmarkedCount})
              </Button>
            )}
            <Button size="lg" onClick={() => openMarkModal()}>
              <Plus className="h-5 w-5" />
              {t.attendance.markManual}
            </Button>
          </>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "daily" | "calendar")}
      >
        <TabsList>
          <TabsTrigger value="daily">
            <Clock className="h-4 w-4" />
            {t.attendance.dailyTab}
          </TabsTrigger>
          <TabsTrigger value="calendar">
            <CalendarIcon className="h-4 w-4" />
            {t.attendance.calendarTab}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="daily" className="space-y-5">
          {/* Date & Status Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <Card>
              <CardContent className="p-3.5 text-center">
                <p className="text-xs font-medium text-muted-foreground">
                  {t.attendance.summary.present}
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {summary.present}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5 text-center">
                <p className="text-xs font-medium text-muted-foreground">
                  {t.attendance.summary.absent}
                </p>
                <p className="mt-1 text-2xl font-bold text-red-600 dark:text-red-400">
                  {summary.absent}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5 text-center">
                <p className="text-xs font-medium text-muted-foreground">
                  {t.attendance.summary.halfDay}
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
                  {summary.halfDay}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5 text-center">
                <p className="text-xs font-medium text-muted-foreground">
                  {t.attendance.summary.paidLeave}
                </p>
                <p className="mt-1 text-2xl font-bold text-blue-600 dark:text-blue-400">
                  {summary.paidLeave}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5 text-center">
                <p className="text-xs font-medium text-muted-foreground">
                  {t.attendance.summary.unpaidLeave}
                </p>
                <p className="mt-1 text-2xl font-bold text-purple-600 dark:text-purple-400">
                  {summary.unpaidLeave}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5 text-center">
                <p className="text-xs font-medium text-muted-foreground">
                  {t.attendance.summary.biometricCount}
                </p>
                <p className="mt-1 text-2xl font-bold text-primary">
                  {summary.biometric}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5 text-center">
                <p className="text-xs font-medium text-muted-foreground">
                  {t.attendance.summary.manualCount}
                </p>
                <p className="mt-1 text-2xl font-bold text-foreground">
                  {summary.manual}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Filter Bar */}
          <Card>
            <CardContent className="p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="md:col-span-3 flex items-center gap-2">
                  <Input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    aria-label={t.attendance.selectedDate}
                  />
                  {selectedDate !== today && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedDate(today)}
                    >
                      {t.attendance.todayLabel}
                    </Button>
                  )}
                </div>

                <div className="relative md:col-span-4">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.attendance.searchPlaceholder}
                    className="pl-10"
                  />
                </div>

                <div className="md:col-span-2">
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

                <div className="md:col-span-3">
                  <Select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="ALL">{t.attendance.allStatuses}</option>
                    <option value="Present">
                      {t.attendance.statuses.Present}
                    </option>
                    <option value="Absent">
                      {t.attendance.statuses.Absent}
                    </option>
                    <option value="Half Day">
                      {t.attendance.statuses["Half Day"]}
                    </option>
                    <option value="Paid Leave">
                      {t.attendance.statuses["Paid Leave"]}
                    </option>
                    <option value="Unpaid Leave">
                      {t.attendance.statuses["Unpaid Leave"]}
                    </option>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Daily Attendance Table */}
          {mergedRows.length === 0 ? (
            <EmptyState title={t.app.noData} />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.attendance.table.employeeId}</TableHead>
                    <TableHead>{t.attendance.table.employeeName}</TableHead>
                    <TableHead>{t.attendance.table.checkIn}</TableHead>
                    <TableHead>{t.attendance.table.checkOut}</TableHead>
                    <TableHead>{t.attendance.table.workingHours}</TableHead>
                    <TableHead>{t.attendance.table.overtime}</TableHead>
                    <TableHead>{t.attendance.table.status}</TableHead>
                    <TableHead>{t.attendance.table.source}</TableHead>
                    <TableHead className="text-right">
                      {t.attendance.table.actions}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mergedRows.map(({ employee, record }) => (
                    <TableRow key={employee.id}>
                      <TableCell className="font-bold text-primary">
                        {employee.id}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <EmployeeAvatar
                            name={employee.fullName}
                            photo={employee.photo}
                            size="sm"
                          />
                          <div>
                            <p className="font-semibold text-foreground">
                              {employee.fullName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {translateDept(employee.department)}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{record?.checkIn || "-"}</span>
                          {record?.isLate && (
                            <Badge variant="warning" className="text-xs px-2 py-0">
                              {t.attendance.table.lateTag}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>{record?.checkOut || "-"}</TableCell>
                      <TableCell>
                        {record ? `${record.workingHours} ${t.app.hrs}` : "-"}
                      </TableCell>
                      <TableCell>
                        {record && record.overtimeHours > 0 ? (
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            +{record.overtimeHours} {t.app.hrs}
                          </span>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell>
                        {record ? (
                          <AttendanceStatusBadge status={record.status} />
                        ) : (
                          <Badge variant="outline">--</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {record ? (
                          <AttendanceSourceBadge source={record.source} />
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant={record ? "secondary" : "default"}
                          onClick={() => openMarkModal(employee, record)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {record ? t.app.edit : t.dashboard.markPresentNow}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="calendar" className="space-y-5">
          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>{t.attendance.calendarTab}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t.attendance.calendar.instruction}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={calMonth}
                  onChange={(e) => setCalMonth(Number(e.target.value))}
                  aria-label={t.attendance.calendar.month}
                >
                  {monthOptions.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </Select>
                <Select
                  value={calYear}
                  onChange={(e) => setCalYear(Number(e.target.value))}
                  aria-label={t.attendance.calendar.year}
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </Select>
              </div>
            </CardHeader>

            <CardContent>
              <div className="grid grid-cols-7 gap-2 text-center text-sm font-semibold text-muted-foreground mb-2">
                {t.attendance.calendar.weekdays.map((day) => (
                  <div key={day} className="py-1.5">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-2">
                {calendarDays.map((cell, index) => {
                  if (!cell.dateISO) {
                    return <div key={`empty-${index}`} className="h-24" />;
                  }
                  const isSelected = cell.dateISO === selectedDate;
                  const isToday = cell.dateISO === today;
                  return (
                    <button
                      key={cell.dateISO}
                      type="button"
                      onClick={() => {
                        setSelectedDate(cell.dateISO!);
                        setActiveTab("daily");
                      }}
                      className={cn(
                        "flex h-24 flex-col justify-between rounded-xl border p-2 text-left transition-all hover:border-primary hover:bg-accent/40",
                        isSelected && "border-2 border-primary bg-primary/5",
                        isToday && "ring-2 ring-primary/40"
                      )}
                    >
                      <span
                        className={cn(
                          "text-sm font-bold",
                          isToday ? "text-primary" : "text-foreground"
                        )}
                      >
                        {cell.dayNum}
                      </span>

                      <div className="space-y-1 text-xs font-semibold">
                        {cell.present > 0 && (
                          <div className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {t.attendance.calendar.presentShort}: {cell.present}
                          </div>
                        )}
                        {cell.absent > 0 && (
                          <div className="rounded bg-red-100 px-1.5 py-0.5 text-red-800 dark:bg-red-950/60 dark:text-red-300">
                            {t.attendance.calendar.absentShort}: {cell.absent}
                          </div>
                        )}
                        {cell.leave > 0 && (
                          <div className="rounded bg-blue-100 px-1.5 py-0.5 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                            {t.attendance.calendar.leaveShort}: {cell.leave}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl bg-muted/50 px-4 py-3 text-sm">
                <span>
                  {t.attendance.calendar.dayDetails}{" "}
                  <strong>{formatDateDDMMYYYY(selectedDate)}</strong>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab("daily")}
                >
                  {t.attendance.dailyTab}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Manual / Edit Attendance Modal */}
      <AttendanceFormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        employees={employees}
        initialDate={selectedDate}
        editingRecord={editingRecord}
        defaultEmployeeId={defaultEmpId}
        onSaved={() => setRefreshTick((v) => v + 1)}
      />

      {/* Bulk Mark Confirm */}
      <ConfirmDialog
        open={bulkConfirmOpen}
        onOpenChange={setBulkConfirmOpen}
        title={t.attendance.quickMarkConfirmTitle}
        description={formatText(t.attendance.quickMarkConfirmDesc, {
          count: unmarkedCount,
          date: formatDateDDMMYYYY(selectedDate),
        })}
        variant="success"
        onConfirm={handleBulkMarkPresent}
      />
    </div>
  );
};

