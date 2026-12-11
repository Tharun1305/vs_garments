import React, { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Clock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import { attendanceService } from "@/services/attendanceService";
import { settingsService } from "@/services/settingsService";
import { weeklySalaryService } from "@/services/weeklySalaryService";
import type { AttendanceRecord, Employee } from "@/types";
import {
  calculateWorkingHours,
  formatCurrencyINR,
  getTodayISO,
} from "@/utils/dateFormatter";
import { calculateShiftWage } from "@/utils/salaryCalculator";

interface AttendanceFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  initialDate?: string;
  editingRecord?: AttendanceRecord | null;
  defaultEmployeeId?: string;
  onSaved: () => void;
}

export const AttendanceFormModal: React.FC<AttendanceFormModalProps> = ({
  open,
  onOpenChange,
  employees,
  initialDate,
  editingRecord,
  defaultEmployeeId,
  onSaved,
}) => {
  const { t, translateName } = useLanguage();
  const { showToast } = useToast();
  const settings = settingsService.get();
  const [adminConfirmed, setAdminConfirmed] = useState(false);
  const [overrideWage, setOverrideWage] = useState<string>("auto");

  const schema = useMemo(
    () =>
      z.object({
        employeeId: z.string().min(1, t.app.required),
        date: z.string().min(1, t.app.required),
        status: z.enum([
          "Present",
          "Absent",
          "Half Day",
          "Paid Leave",
          "Unpaid Leave",
        ]),
        checkIn: z.string().optional(),
        checkOut: z.string().optional(),
        source: z.enum(["Manual", "Biometric"]),
        notes: z.string().optional(),
      }),
    [t]
  );

  type FormValues = z.infer<typeof schema>;

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === "Active"),
    [employees]
  );

  const {
    register,
    handleSubmit,
    reset,
    trigger,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      employeeId: "",
      date: initialDate || getTodayISO(),
      status: "Present",
      checkIn: "09:00",
      checkOut: "18:00",
      source: "Manual",
      notes: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setAdminConfirmed(false);
    setOverrideWage(
      editingRecord?.verificationStatus === "Verified" &&
        editingRecord.approvedWage !== undefined
        ? String(editingRecord.approvedWage)
        : "auto"
    );
    if (editingRecord) {
      reset({
        employeeId: editingRecord.employeeId,
        date: editingRecord.date,
        status: editingRecord.status,
        checkIn: editingRecord.checkIn ?? "",
        checkOut: editingRecord.checkOut ?? "",
        source: editingRecord.source,
        notes: editingRecord.notes || "",
      });
    } else {
      reset({
        employeeId:
          defaultEmployeeId || activeEmployees[0]?.id || employees[0]?.id || "",
        date: initialDate || getTodayISO(),
        status: "Present",
        checkIn: "09:00",
        checkOut: "18:00",
        source: "Manual",
        notes: "",
      });
    }
  }, [
    open,
    editingRecord,
    defaultEmployeeId,
    initialDate,
    activeEmployees,
    employees,
    reset,
  ]);

  useEffect(() => {
    const errorFields = Object.keys(errors) as Array<keyof FormValues>;
    if (open && errorFields.length > 0) {
      void trigger(errorFields);
    }
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps

  const watchedEmployeeId = watch("employeeId");
  const watchedStatus = watch("status");
  const watchedIn = watch("checkIn") || "";
  const watchedOut = watch("checkOut") || "";
  const showTimes =
    watchedStatus === "Present" || watchedStatus === "Half Day";

  const previewHours = useMemo(() => {
    if (!showTimes) return { workingHours: 0, overtimeHours: 0 };
    return calculateWorkingHours(
      watchedIn,
      watchedOut,
      settings.attendance.standardDailyHours
    );
  }, [showTimes, watchedIn, watchedOut, settings.attendance.standardDailyHours]);

  const previewWage = useMemo(
    () =>
      calculateShiftWage(
        showTimes ? watchedIn : "",
        showTimes ? watchedOut : "",
        watchedStatus,
        settings.salary.shiftWageRules,
        {
          employeeId: watchedEmployeeId,
          ...(overrideWage !== "auto"
            ? {
                verificationStatus: "Verified" as const,
                approvedWage: Number(overrideWage),
              }
            : {}),
        }
      ),
    [
      watchedEmployeeId,
      showTimes,
      watchedIn,
      watchedOut,
      watchedStatus,
      settings.salary.shiftWageRules,
      overrideWage,
    ]
  );

  const requiresAdminConfirm = Boolean(
    editingRecord &&
      (editingRecord.source === "Biometric" ||
        editingRecord.missingPunch ||
        editingRecord.pendingVerification)
  );

  const onSubmit = (values: FormValues) => {
    if (requiresAdminConfirm && !adminConfirmed) {
      showToast(t.attendance.form.adminPermissionRequired, "warning");
      return;
    }
    attendanceService.upsertRecord({
      employeeId: values.employeeId,
      date: values.date,
      status: values.status,
      checkIn: showTimes ? values.checkIn : "",
      checkOut: showTimes ? values.checkOut : "",
      source: values.source,
      notes: values.notes,
      correctedByAdmin: Boolean(editingRecord) || values.source === "Manual",
      verificationStatus: overrideWage !== "auto" ? "Verified" : undefined,
      approvedWage:
        overrideWage !== "auto" ? Number(overrideWage) : undefined,
    });
    const { allWeeks } = weeklySalaryService.syncAndGetAll();
    void weeklySalaryService.persistToBackend(
      attendanceService.getAll(),
      allWeeks
    );
    showToast(
      editingRecord ? t.attendance.toast.updated : t.attendance.toast.saved,
      "success"
    );
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editingRecord
              ? t.attendance.editAttendance
              : t.attendance.markManual}
          </DialogTitle>
          <DialogDescription>{t.attendance.form.instruction}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="att-emp">{t.attendance.form.employee}</Label>
            <Select
              id="att-emp"
              {...register("employeeId")}
              disabled={Boolean(editingRecord)}
            >
              <option value="">{t.attendance.form.selectEmployee}</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.id} - {translateName(emp.fullName, emp.fullNameTa)}
                </option>
              ))}
            </Select>
            {errors.employeeId && (
              <p className="text-sm text-destructive">
                {errors.employeeId.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="att-date">{t.attendance.form.date}</Label>
              <Input
                id="att-date"
                type="date"
                {...register("date")}
                disabled={Boolean(editingRecord)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="att-status">{t.attendance.form.status}</Label>
              <Select id="att-status" {...register("status")}>
                <option value="Present">{t.attendance.statuses.Present}</option>
                <option value="Absent">{t.attendance.statuses.Absent}</option>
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

          {showTimes && (
            <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="att-in">{t.attendance.form.checkIn}</Label>
                  <Input id="att-in" type="time" {...register("checkIn")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="att-out">{t.attendance.form.checkOut}</Label>
                  <Input id="att-out" type="time" {...register("checkOut")} />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm font-medium text-muted-foreground">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    {t.attendance.table.workingHours}:{" "}
                    <strong className="text-foreground">
                      {previewHours.workingHours} {t.app.hrs}
                    </strong>
                  </span>
                  <span>
                    {t.attendance.table.overtime}:{" "}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {previewHours.overtimeHours} {t.app.hrs}
                    </strong>
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground">
                  {t.attendance.form.shiftWagePreview}:{" "}
                  <strong className="text-[#3478F6]">
                    {t.attendance.shifts[previewWage.shiftBreakdown]} •{" "}
                    {formatCurrencyINR(previewWage.dailyWage)}
                  </strong>
                </span>
              </div>

              {previewWage.missingPunch && (
                <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{t.attendance.form.missingPunchWarning}</span>
                </div>
              )}

              {(previewWage.pendingVerification || editingRecord?.pendingVerification || overrideWage !== "auto") && (
                <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                  <Label htmlFor="att-verify-wage" className="text-xs">
                    {t.attendance.form.adminVerifyWageLabel}
                  </Label>
                  <Select
                    id="att-verify-wage"
                    value={overrideWage}
                    onChange={(e) => setOverrideWage(e.target.value)}
                    className="h-9 text-xs"
                  >
                    <option value="auto">
                      {t.attendance.form.autoCalculateRule}
                    </option>
                    <option value="420">
                      {t.attendance.form.approveDayShift}
                    </option>
                    <option value="550">
                      {t.attendance.form.approveFullDay}
                    </option>
                    <option value="0">
                      {t.attendance.form.approveZero}
                    </option>
                  </Select>
                </div>
              )}
            </div>
          )}

          {requiresAdminConfirm && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-sm font-medium text-foreground">
              <input
                type="checkbox"
                checked={adminConfirmed}
                onChange={(e) => setAdminConfirmed(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-[#3478F6]"
              />
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#3478F6]" />
              <span>{t.attendance.form.adminPermissionConfirm}</span>
            </label>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="att-source">{t.attendance.form.source}</Label>
            <Select id="att-source" {...register("source")}>
              <option value="Manual">{t.attendance.sources.Manual}</option>
              <option value="Biometric">
                {t.attendance.sources.Biometric}
              </option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="att-notes">{t.attendance.form.notes}</Label>
            <Textarea
              id="att-notes"
              rows={2}
              placeholder={t.attendance.form.notesPlaceholder}
              {...register("notes")}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t.app.cancel}
            </Button>
            <Button type="submit">{t.app.save}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

