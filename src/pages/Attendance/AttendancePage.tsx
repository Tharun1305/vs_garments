import React, { Suspense, lazy, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useToast } from "@/hooks/useToast";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { hrmsHydrationService } from "@/services/hrmsHydrationService";
import type { AttendanceRecord, Employee } from "@/types";
import { cn } from "@/utils/cn";
import {
  formatCurrencyINR,
  formatDateDDMMYYYY,
  getMonthOptions,
  getTodayISO,
} from "@/utils/dateFormatter";
import { matchesNameSearch } from "@/utils/tamilNames";

const AttendanceFormModal = lazy(() =>
  import("@/components/forms/AttendanceFormModal").then((m) => ({
    default: m.AttendanceFormModal,
  }))
);

const ATT_BATCH_SIZE = 20;

interface AttendanceItemProps {
  employee: Employee;
  displayName: string;
  record: AttendanceRecord | null;
  hrsLabel: string;
  lateLabel: string;
  shiftLabel: string;
  adminFixedLabel: string;
  actionLabel: string;
  onMark: (emp: Employee, rec: AttendanceRecord | null) => void;
  onCorrectWage?: (emp: Employee, rec: AttendanceRecord) => void;
}

const AttendanceDesktopRow = React.memo<AttendanceItemProps>(
  ({
    employee,
    displayName,
    record,
    hrsLabel,
    lateLabel,
    shiftLabel,
    adminFixedLabel,
    actionLabel,
    onMark,
    onCorrectWage,
  }) => (
    <TableRow>
      <TableCell className="font-bold text-primary">{employee.id}</TableCell>
      <TableCell>
        <div className="flex items-center gap-2.5">
          <EmployeeAvatar
            name={employee.fullName}
            photo={employee.photo}
            size="sm"
          />
          <div>
            <p className="font-semibold text-foreground">{displayName}</p>
            <p className="text-[11px] text-muted-foreground">
              {employee.attendanceOnly
                ? "Attendance Only"
                : employee.fullShiftSalary != null && employee.halfShiftSalary != null
                  ? `Custom (Full ₹${employee.fullShiftSalary} / Half ₹${employee.halfShiftSalary})`
                  : employee.shiftAssignment === "BOTH"
                    ? "Both Shifts"
                    : employee.shiftAssignment === "SHIFT_1"
                      ? "Shift 1 Only"
                      : employee.shiftAssignment === "SHIFT_2"
                        ? "Shift 2 Only"
                        : "Factory Default (₹420 / ₹550)"}
            </p>
          </div>
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <div className="flex items-center gap-1.5">
          <span>{record?.checkIn || "-"}</span>
          {record?.isLate && (
            <Badge variant="warning" className="text-xs px-2 py-0">
              {lateLabel}
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1.5">
          <span>{record?.checkOut || (record?.missingPunch ? "Pending" : "-")}</span>
          {record?.missingPunch && (
            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
          )}
        </div>
      </TableCell>
      <TableCell>
        {record ? `${record.workingHours} ${hrsLabel}` : "-"}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {employee.attendanceOnly ? (
          <Badge variant="outline" className="text-[11px] text-muted-foreground">
            Attendance Only — Wage Not Applicable
          </Badge>
        ) : record ? (
          <div className="space-y-0.5">
            <Badge
              variant={
                record.missingPunch
                  ? "warning"
                  : (record.dailyWage || 0) > 0
                    ? "success"
                    : "outline"
              }
              className="text-xs"
            >
              {shiftLabel} • {formatCurrencyINR(record.dailyWage || 0)}
            </Badge>
            <div className="text-[10px] text-muted-foreground">
              S1: {record.shift1Completed ? "✓" : "—"} {formatCurrencyINR(record.shift1Pay || 0)}
              {" • "}
              S2: {record.shift2Completed ? "✓" : "—"} {formatCurrencyINR(record.shift2Pay || 0)}
            </div>
            {record.pendingVerification && record.notes && (
              <div className="text-[10px] text-amber-600 dark:text-amber-400">
                {record.notes}
              </div>
            )}
            {record.correctedByAdmin && (
              <div className="text-[10px] text-amber-600 dark:text-amber-400">
                Auto: {formatCurrencyINR(record.autoCalculatedWage ?? 0)} → Final: {formatCurrencyINR(record.dailyWage || 0)}
              </div>
            )}
          </div>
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
          <div className="flex items-center gap-1">
            <AttendanceSourceBadge source={record.source} />
            {record.correctedByAdmin && (
              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                {adminFixedLabel}
              </Badge>
            )}
          </div>
        ) : (
          "-"
        )}
      </TableCell>
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-1.5">
          {record && onCorrectWage && !employee.attendanceOnly && (
            <Button
              size="sm"
              variant="outline"
              className="whitespace-nowrap shrink-0"
              onClick={() => onCorrectWage(employee, record)}
            >
              Adjust Salary
            </Button>
          )}
          <Button
            size="sm"
            variant={record ? "secondary" : "default"}
            className="whitespace-nowrap shrink-0"
            onClick={() => onMark(employee, record)}
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" />
            {actionLabel}
          </Button>
        </div>
      </TableCell>
    </TableRow>
  )
);
AttendanceDesktopRow.displayName = "AttendanceDesktopRow";

interface AttendanceMobileProps extends AttendanceItemProps {
  checkInLabel: string;
  checkOutLabel: string;
  hoursLabel: string;
  shiftWageColLabel: string;
}

const AttendanceMobileCard = React.memo<AttendanceMobileProps>(
  ({
    employee,
    displayName,
    record,
    hrsLabel,
    lateLabel,
    shiftLabel,
    adminFixedLabel,
    actionLabel,
    checkInLabel,
    checkOutLabel,
    hoursLabel,
    shiftWageColLabel,
    onMark,
    onCorrectWage,
  }) => (
    <Card className="cv-card">
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex min-w-[165px] flex-1 items-center gap-3">
            <EmployeeAvatar
              name={employee.fullName}
              photo={employee.photo}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-bold leading-snug text-foreground">
                {displayName}
              </p>
              <p className="break-words text-xs text-muted-foreground">
                {employee.id}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {record ? (
              <>
                <AttendanceStatusBadge status={record.status} />
                <AttendanceSourceBadge source={record.source} />
                {record.correctedByAdmin && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    {adminFixedLabel}
                  </Badge>
                )}
              </>
            ) : (
              <Badge variant="outline">--</Badge>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
          <div className="min-w-0 flex flex-wrap items-center gap-1 break-words">
            <span>{checkInLabel}:</span>
            <strong className="text-foreground">{record?.checkIn || "-"}</strong>
            {record?.isLate && (
              <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                {lateLabel}
              </Badge>
            )}
          </div>
          <div className="min-w-0 break-words">
            <span>{checkOutLabel}: </span>
            <strong className="text-foreground">{record?.checkOut || "-"}</strong>
          </div>
          <div className="min-w-0 break-words">
            <span>{hoursLabel}: </span>
            <strong className="text-foreground">
              {record ? `${record.workingHours} ${hrsLabel}` : "-"}
            </strong>
          </div>
          <div className="min-w-0 break-words">
            <span>{shiftWageColLabel}: </span>
            <strong
              className={
                employee.attendanceOnly
                  ? "text-muted-foreground"
                  : record?.missingPunch
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-[#3478F6]"
              }
            >
              {employee.attendanceOnly
                ? "Attendance Only — Wage Not Applicable"
                : record
                  ? `${shiftLabel} • ${formatCurrencyINR(record.dailyWage || 0)}`
                  : "-"}
            </strong>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {record && onCorrectWage && !employee.attendanceOnly && (
            <Button
              size="default"
              variant="outline"
              className="w-full"
              onClick={() => onCorrectWage(employee, record)}
            >
              Adjust Salary
            </Button>
          )}
          <Button
            size="default"
            variant={record ? "secondary" : "default"}
            className="w-full"
            onClick={() => onMark(employee, record)}
          >
            <Pencil className="h-4 w-4" />
            {actionLabel}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
);
AttendanceMobileCard.displayName = "AttendanceMobileCard";

export const AttendancePage: React.FC = () => {
  const { language, t, translateName, formatText } = useLanguage();
  const { showToast } = useToast();
  const isDesktop = useMediaQuery("(min-width: 1280px)");
  const isSmUp = useMediaQuery("(min-width: 640px)");

  const today = getTodayISO();
  const [selectedDate, setSelectedDate] = useState(today);
  const [activeTab, setActiveTab] = useState<"daily" | "calendar">("daily");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [visibleLimit, setVisibleLimit] = useState(ATT_BATCH_SIZE);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      void hrmsHydrationService.hydrateFromBackend().then((ok) => {
        if (ok) setRefreshTick((v) => v + 1);
      });
    }, 30000);
    return () => clearInterval(id);
  }, []);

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
  const [manualWageTarget, setManualWageTarget] = useState<{
    employee: Employee;
    record: AttendanceRecord;
  } | null>(null);
  const [manualWageAmount, setManualWageAmount] = useState("");
  const [manualWageReason, setManualWageReason] = useState("");
  const [savingManualWage, setSavingManualWage] = useState(false);

  const openManualWageModal = useCallback(
    (employee: Employee, record: AttendanceRecord) => {
      setManualWageTarget({ employee, record });
      setManualWageAmount(String(record.approvedWage ?? record.dailyWage ?? 0));
      setManualWageReason(record.correctionReason || "");
    },
    []
  );

  const handleSaveManualWage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualWageTarget) return;
    if (manualWageTarget.employee.attendanceOnly) {
      showToast("Attendance Only — Wage Not Applicable", "error");
      return;
    }
    const trimmed = manualWageAmount.trim();
    const amt = trimmed === "" ? Number.NaN : Number(trimmed);
    if (!Number.isFinite(amt) || amt < 0) {
      showToast("Enter a valid non-negative salary amount", "error");
      return;
    }
    setSavingManualWage(true);
    try {
      const saved = await attendanceService.saveManualWageCorrection(
        manualWageTarget.employee.id,
        manualWageTarget.record.date,
        amt,
        manualWageReason.trim() || undefined
      );
      showToast(
        saved.finalizedPayrollLocked
          ? `Saved manual salary ₹${amt.toLocaleString("en-IN")} (finalized payroll unchanged — requires separate payroll adjustment)`
          : `Saved manual salary ₹${amt.toLocaleString("en-IN")} for ${manualWageTarget.employee.fullName}`,
        "success"
      );
      setManualWageTarget(null);
      setRefreshTick((v) => v + 1);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save manual wage correction",
        "error"
      );
    } finally {
      setSavingManualWage(false);
    }
  };

  const { employees, activeEmployees, dayRecords, allAttendance } =
    useMemo(() => {
      void refreshTick;
      const allEmps = employeeService.getAll();
      const activeEmps = allEmps.filter((e) => e.status === "Active");
      const records = attendanceService.getByDate(selectedDate);
      const allAtt =
        activeTab === "calendar" ? attendanceService.getAll() : [];
      return {
        employees: allEmps,
        activeEmployees: activeEmps,
        dayRecords: records,
        allAttendance: allAtt,
      };
    }, [refreshTick, selectedDate, activeTab]);

  const recordMap = useMemo(() => {
    const m = new Map<string, AttendanceRecord>();
    dayRecords.forEach((r) => m.set(r.employeeId, r));
    return m;
  }, [dayRecords]);

  // Combined view of active employees for the selected date
  const mergedRows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return activeEmployees
      .map((emp) => ({
        employee: emp,
        record: recordMap.get(emp.id) || null,
      }))
      .filter(({ employee, record }) => {
        if (statusFilter === "MISSING_PUNCH") {
          if (!record?.missingPunch) return false;
        } else if (statusFilter === "PENDING_VERIFICATION") {
          if (!record?.pendingVerification || record?.missingPunch) return false;
        } else if (statusFilter !== "ALL") {
          if (!record || record.status !== statusFilter) return false;
        }
        if (!q) return true;
        return (
          matchesNameSearch(employee.fullName, q, employee.fullNameTa) ||
          employee.id.toLowerCase().includes(q) ||
          employee.biometricId.toLowerCase().includes(q)
        );
      });
  }, [activeEmployees, recordMap, statusFilter, deferredSearch]);

  useEffect(() => {
    setVisibleLimit(ATT_BATCH_SIZE);
  }, [selectedDate, deferredSearch, statusFilter]);

  const visibleRows = useMemo(
    () => mergedRows.slice(0, visibleLimit),
    [mergedRows, visibleLimit]
  );

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let halfDay = 0;
    let paidLeave = 0;
    let unpaidLeave = 0;
    let biometric = 0;
    let manual = 0;
    let missingPunch = 0;
    let pendingVerification = 0;
    let dailyPayable = 0;
    const attendanceOnlyIds = new Set(
      employees.filter((e) => e.attendanceOnly).map((e) => e.id)
    );
    for (const r of dayRecords) {
      if (r.status === "Present") present += 1;
      else if (r.status === "Absent") absent += 1;
      else if (r.status === "Half Day") halfDay += 1;
      else if (r.status === "Paid Leave") paidLeave += 1;
      else if (r.status === "Unpaid Leave") unpaidLeave += 1;
      if (r.source === "Biometric") biometric += 1;
      else if (r.source === "Manual") manual += 1;
      if (r.missingPunch) missingPunch += 1;
      else if (r.pendingVerification) pendingVerification += 1;
      if (!attendanceOnlyIds.has(r.employeeId)) {
        dailyPayable += r.dailyWage || 0;
      }
    }
    return {
      present,
      absent,
      halfDay,
      paidLeave,
      unpaidLeave,
      biometric,
      manual,
      missingPunch,
      pendingVerification,
      dailyPayable,
    };
  }, [dayRecords]);

  const unmarkedCount = useMemo(
    () => activeEmployees.filter((e) => !recordMap.has(e.id)).length,
    [activeEmployees, recordMap]
  );

  // Calendar grid generation (single O(N) pass indexing by date)
  const calendarDays = useMemo(() => {
    if (activeTab !== "calendar") return [];
    const monthPrefix = `${calYear}-${String(calMonth).padStart(2, "0")}-`;
    const byDate = new Map<
      string,
      { present: number; absent: number; leave: number }
    >();
    for (const r of allAttendance) {
      if (!r.date.startsWith(monthPrefix)) continue;
      let counts = byDate.get(r.date);
      if (!counts) {
        counts = { present: 0, absent: 0, leave: 0 };
        byDate.set(r.date, counts);
      }
      if (r.status === "Present" || r.status === "Half Day") {
        counts.present += 1;
      } else if (r.status === "Absent") {
        counts.absent += 1;
      } else if (r.status === "Paid Leave" || r.status === "Unpaid Leave") {
        counts.leave += 1;
      }
    }

    const firstDay = new Date(calYear, calMonth - 1, 1);
    const startWeekday = firstDay.getDay();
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
      const dateISO = `${monthPrefix}${String(d).padStart(2, "0")}`;
      const counts = byDate.get(dateISO) || { present: 0, absent: 0, leave: 0 };
      cells.push({
        dateISO,
        dayNum: d,
        ...counts,
      });
    }

    return cells;
  }, [activeTab, calMonth, calYear, allAttendance]);

  const openMarkModal = useCallback(
    (emp?: Employee, record?: AttendanceRecord | null) => {
      setEditingRecord(record || null);
      setDefaultEmpId(emp?.id);
      setModalOpen(true);
    },
    []
  );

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
        actions={
          <div className="flex w-full sm:w-auto flex-col min-[380px]:flex-row flex-wrap gap-2">
            {unmarkedCount > 0 && (
              <Button
                variant="success"
                size="lg"
                className="flex-1 sm:flex-none"
                onClick={() => setBulkConfirmOpen(true)}
              >
                <CheckCheck className="h-5 w-5 shrink-0" />
                {t.attendance.quickMarkAllPresent} ({unmarkedCount})
              </Button>
            )}
            <Button
              size="lg"
              className="flex-1 sm:flex-none"
              onClick={() => openMarkModal()}
            >
              <Plus className="h-5 w-5 shrink-0" />
              {t.attendance.markManual}
            </Button>
          </div>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "daily" | "calendar")}
      >
        <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
          <TabsTrigger value="daily">
            <Clock className="h-4 w-4 shrink-0" />
            {t.attendance.dailyTab}
          </TabsTrigger>
          <TabsTrigger value="calendar">
            <CalendarIcon className="h-4 w-4 shrink-0" />
            {t.attendance.calendarTab}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="daily" className="space-y-5">
          {/* Date & Status Summary Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-4 xl:grid-cols-7">
            <Card className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:block sm:p-4 sm:text-center sm:space-y-1.5">
                <p className="min-w-0 break-words text-xs font-medium leading-snug text-muted-foreground">
                  {t.attendance.summary.present}
                </p>
                <p className="shrink-0 text-lg sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {summary.present}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:block sm:p-4 sm:text-center sm:space-y-1.5">
                <p className="min-w-0 break-words text-xs font-medium leading-snug text-muted-foreground">
                  {t.attendance.summary.absent}
                </p>
                <p className="shrink-0 text-lg sm:text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                  {summary.absent}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:block sm:p-4 sm:text-center sm:space-y-1.5">
                <p className="min-w-0 break-words text-xs font-medium leading-snug text-muted-foreground">
                  {t.attendance.summary.halfDay}
                </p>
                <p className="shrink-0 text-lg sm:text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {summary.halfDay}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:block sm:p-4 sm:text-center sm:space-y-1.5">
                <p className="min-w-0 break-words text-xs font-medium leading-snug text-muted-foreground">
                  {t.attendance.summary.paidLeave}
                </p>
                <p className="shrink-0 text-lg sm:text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                  {summary.paidLeave}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:block sm:p-4 sm:text-center sm:space-y-1.5">
                <p className="min-w-0 break-words text-xs font-medium leading-snug text-muted-foreground">
                  {t.attendance.summary.unpaidLeave}
                </p>
                <p className="shrink-0 text-lg sm:text-2xl font-bold text-foreground tabular-nums">
                  {summary.unpaidLeave}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:block sm:p-4 sm:text-center sm:space-y-1.5">
                <p className="min-w-0 break-words text-xs font-medium leading-snug text-muted-foreground">
                  {t.attendance.summary.biometricCount}
                </p>
                <p className="shrink-0 text-lg sm:text-2xl font-bold text-primary tabular-nums">
                  {summary.biometric}
                </p>
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="flex items-center justify-between gap-2 px-3.5 py-2.5 sm:block sm:p-4 sm:text-center sm:space-y-1.5">
                <p className="min-w-0 break-words text-xs font-medium leading-snug text-muted-foreground">
                  {t.attendance.summary.manualCount}
                </p>
                <p className="shrink-0 text-lg sm:text-2xl font-bold text-foreground tabular-nums">
                  {summary.manual}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Shift Wage Total & Missing Punch Alert Bar */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Card className="border-border">
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    {t.attendance.summary.totalDailyPayable} ({formatDateDDMMYYYY(selectedDate)})
                  </p>
                  <p className="mt-0.5 text-xl sm:text-2xl font-bold text-[#3478F6] tabular-nums">
                    {formatCurrencyINR(summary.dailyPayable)}
                  </p>
                </div>
                <Badge variant="outline" className="text-xs">
                  ₹420 / ₹550
                </Badge>
              </CardContent>
            </Card>

            <Card
              className={
                summary.missingPunch > 0
                  ? "border-amber-500/40 bg-amber-500/5"
                  : "border-border"
              }
            >
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle
                    className={
                      summary.missingPunch > 0
                        ? "h-5 w-5 text-amber-500 shrink-0"
                        : "h-5 w-5 text-muted-foreground shrink-0"
                    }
                  />
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      {t.attendance.summary.missingPunchCount}
                    </p>
                    <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums">
                      {summary.missingPunch}
                    </p>
                  </div>
                </div>
                {summary.missingPunch > 0 && (
                  <Button
                    variant={
                      statusFilter === "MISSING_PUNCH" ? "default" : "outline"
                    }
                    size="sm"
                    onClick={() =>
                      setStatusFilter((prev) =>
                        prev === "MISSING_PUNCH" ? "ALL" : "MISSING_PUNCH"
                      )
                    }
                  >
                    {statusFilter === "MISSING_PUNCH"
                      ? t.app.all
                      : t.dashboard.fixPunch}
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Filter Bar */}
          <Card>
            <CardContent className="p-4 sm:p-5">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="md:col-span-4 xl:col-span-3 flex flex-wrap items-center gap-2">
                  <Input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    aria-label={t.attendance.selectedDate}
                    className="flex-1 min-w-[140px]"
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

                <div className="relative md:col-span-5 xl:col-span-6">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.attendance.searchPlaceholder}
                    className="pl-10"
                  />
                </div>

                <div className="md:col-span-3 xl:col-span-3">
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
                    <option value="MISSING_PUNCH">
                      {t.attendance.missingOnlyFilter}
                    </option>
                    <option value="PENDING_VERIFICATION">
                      {t.attendance.pendingVerificationFilter} ({summary.pendingVerification})
                    </option>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Daily Attendance Table (Desktop/Tablet) & Cards (Mobile) — only active view mounted */}
          {mergedRows.length === 0 ? (
            <EmptyState title={t.app.noData} />
          ) : (
            <>
              {isDesktop ? (
                <Card className="overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t.attendance.table.employeeId}</TableHead>
                        <TableHead>{t.attendance.table.employeeName}</TableHead>
                        <TableHead>{t.attendance.table.checkIn}</TableHead>
                        <TableHead>{t.attendance.table.checkOut}</TableHead>
                        <TableHead>{t.attendance.table.workingHours}</TableHead>
                        <TableHead>{t.attendance.table.shiftWage}</TableHead>
                        <TableHead>{t.attendance.table.status}</TableHead>
                        <TableHead>{t.attendance.table.source}</TableHead>
                        <TableHead className="text-right">
                          {t.attendance.table.actions}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleRows.map(({ employee, record }) => (
                        <AttendanceDesktopRow
                          key={employee.id}
                          employee={employee}
                          displayName={translateName(employee.fullName, employee.fullNameTa)}
                          record={record}
                          hrsLabel={t.app.hrs}
                          lateLabel={t.attendance.table.lateTag}
                          shiftLabel={
                            record
                              ? t.attendance.shifts[
                                  record.shiftBreakdown || "None"
                                ]
                              : "-"
                          }
                          adminFixedLabel={t.attendance.table.adminFixedTag}
                          actionLabel={
                            record ? t.app.edit : t.dashboard.markPresentNow
                          }
                          onMark={openMarkModal}
                          onCorrectWage={openManualWageModal}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {visibleRows.map(({ employee, record }) => (
                    <AttendanceMobileCard
                      key={employee.id}
                      employee={employee}
                      displayName={translateName(employee.fullName, employee.fullNameTa)}
                      record={record}
                      hrsLabel={t.app.hrs}
                      lateLabel={t.attendance.table.lateTag}
                      shiftLabel={
                        record
                          ? t.attendance.shifts[record.shiftBreakdown || "None"]
                          : "-"
                      }
                      adminFixedLabel={t.attendance.table.adminFixedTag}
                      actionLabel={
                        record ? t.app.edit : t.dashboard.markPresentNow
                      }
                      checkInLabel={t.attendance.table.checkIn}
                      checkOutLabel={t.attendance.table.checkOut}
                      hoursLabel={t.attendance.table.workingHours}
                      shiftWageColLabel={t.attendance.table.shiftWage}
                      onMark={openMarkModal}
                      onCorrectWage={openManualWageModal}
                    />
                  ))}
                </div>
              )}

              {visibleRows.length < mergedRows.length && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs sm:text-sm">
                  <span className="text-muted-foreground">
                    {visibleRows.length} / {mergedRows.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setVisibleLimit((n) => n + ATT_BATCH_SIZE)
                      }
                    >
                      +{Math.min(ATT_BATCH_SIZE, mergedRows.length - visibleRows.length)}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setVisibleLimit(mergedRows.length)}
                    >
                      {t.employees.showAll}
                    </Button>
                  </div>
                </div>
              )}
            </>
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
              <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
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
              {!isSmUp ? (
                /* Mobile Compact 7-Column Calendar (zero horizontal scroll) */
                <div>
                  <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground mb-1.5">
                    {t.attendance.calendar.weekdays.map((day) => (
                      <div key={day} className="truncate py-1">
                        {day}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {calendarDays.map((cell, index) => {
                      if (!cell.dateISO) {
                        return <div key={`m-empty-${index}`} className="h-12" />;
                      }
                      const isSelected = cell.dateISO === selectedDate;
                      const isToday = cell.dateISO === today;
                      return (
                        <button
                          key={`m-${cell.dateISO}`}
                          type="button"
                          onClick={() => {
                            setSelectedDate(cell.dateISO!);
                            setActiveTab("daily");
                          }}
                          className={cn(
                            "flex h-12 flex-col items-center justify-between rounded-lg border p-1 transition-colors",
                            isSelected && "border-2 border-[#3478F6] bg-[#3478F6]/10",
                            isToday && "ring-2 ring-[#3478F6]/40"
                          )}
                        >
                          <span
                            className={cn(
                              "text-xs font-bold",
                              isToday ? "text-primary" : "text-foreground"
                            )}
                          >
                            {cell.dayNum}
                          </span>
                          <div className="flex items-center gap-0.5">
                            {cell.present > 0 && (
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            )}
                            {cell.absent > 0 && (
                              <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                            )}
                            {cell.leave > 0 && (
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* Tablet/Desktop Rich Calendar Grid */
                <div className="overflow-x-auto pb-1">
                  <div className="min-w-[600px]">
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
                          return <div key={`empty-${index}`} className="min-h-[96px]" />;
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
                              "flex min-h-[92px] h-auto flex-col justify-between gap-1.5 rounded-lg border p-2 text-left transition-colors hover:border-[#3478F6] hover:bg-accent/40",
                              isSelected && "border-2 border-[#3478F6] bg-[#3478F6]/5",
                              isToday && "ring-2 ring-[#3478F6]/40"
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
                  </div>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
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

      {/* Manual / Edit Attendance Modal (lazily loaded on open) */}
      {modalOpen && (
        <Suspense fallback={null}>
          <AttendanceFormModal
            open={modalOpen}
            onOpenChange={setModalOpen}
            employees={employees}
            initialDate={selectedDate}
            editingRecord={editingRecord}
            defaultEmployeeId={defaultEmpId}
            onSaved={() => setRefreshTick((v) => v + 1)}
          />
        </Suspense>
      )}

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

      {/* Manual Salary Correction Modal */}
      <Dialog
        open={Boolean(manualWageTarget)}
        onOpenChange={(open) => {
          if (!open) setManualWageTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Manual Salary Correction — {manualWageTarget?.employee.fullName} ({manualWageTarget?.employee.id})
            </DialogTitle>
            <DialogDescription>
              Date: {manualWageTarget?.record.date} • Protected from automatic eSSL sync overwrites.
            </DialogDescription>
          </DialogHeader>
          {manualWageTarget && (
            <form onSubmit={(e) => void handleSaveManualWage(e)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                <div>
                  <span className="text-muted-foreground">Assigned Shift:</span>{" "}
                  <strong>
                    {manualWageTarget.employee.shiftAssignment === "BOTH"
                      ? "Both Shifts"
                      : manualWageTarget.employee.shiftAssignment === "SHIFT_1"
                        ? "Shift 1"
                        : manualWageTarget.employee.shiftAssignment === "SHIFT_2"
                          ? "Shift 2"
                          : manualWageTarget.record.assignedShift || "Unassigned"}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Status:</span>{" "}
                  <strong>
                    {manualWageTarget.record.status}
                    {manualWageTarget.record.isLate ? " (Late Entry)" : ""}
                    {manualWageTarget.record.missingPunch ? " (Incomplete)" : ""}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">eSSL Check-In:</span>{" "}
                  <strong>{manualWageTarget.record.checkIn || "-"}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">eSSL Check-Out:</span>{" "}
                  <strong>{manualWageTarget.record.checkOut || "Pending"}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Original Auto Amount:</span>{" "}
                  <strong>
                    {formatCurrencyINR(
                      manualWageTarget.record.autoCalculatedWage ??
                        manualWageTarget.record.dailyWage ??
                        0
                    )}
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {manualWageTarget.record.correctedByAdmin
                      ? "Previously Approved:"
                      : "Current Final:"}
                  </span>{" "}
                  <strong>{formatCurrencyINR(manualWageTarget.record.dailyWage || 0)}</strong>
                </div>
                {manualWageTarget.record.correctedBy && (
                  <div className="col-span-2 text-[11px] text-muted-foreground">
                    Last corrected by <strong>{manualWageTarget.record.correctedBy}</strong>
                    {manualWageTarget.record.correctedAt
                      ? ` at ${new Date(manualWageTarget.record.correctedAt).toLocaleString("en-IN")}`
                      : ""}
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="manual-wage-input">Final Payable Salary (₹)</Label>
                <Input
                  id="manual-wage-input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={manualWageAmount}
                  onChange={(e) => setManualWageAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="manual-wage-reason">Correction Reason (Optional)</Label>
                <Input
                  id="manual-wage-reason"
                  value={manualWageReason}
                  onChange={(e) => setManualWageReason(e.target.value)}
                  placeholder="e.g. Late arrival approved by supervisor"
                  maxLength={500}
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setManualWageTarget(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingManualWage}>
                  {savingManualWage ? "Saving..." : "Save Correction"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

