import React, { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Upload, X } from "lucide-react";
import { EmployeeAvatar } from "@/components/common/EmployeeAvatar";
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
import { employeeService } from "@/services/employeeService";
import { settingsService } from "@/services/settingsService";
import type { Employee } from "@/types";
import { getTodayISO } from "@/utils/dateFormatter";

interface EmployeeFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee?: Employee | null;
  onSaved: (employee: Employee) => void;
}

export const EmployeeFormModal: React.FC<EmployeeFormModalProps> = ({
  open,
  onOpenChange,
  employee,
  onSaved,
}) => {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const settings = settingsService.get();
  const [photoPreview, setPhotoPreview] = useState<string>("");
  const [attendanceOnly, setAttendanceOnly] = useState(false);
  const [shiftAssignment, setShiftAssignment] = useState<
    "" | "SHIFT_1" | "SHIFT_2" | "BOTH"
  >("");
  const [shift1SalaryInput, setShift1SalaryInput] = useState("");
  const [shift2SalaryInput, setShift2SalaryInput] = useState("");
  const [fullShiftSalaryInput, setFullShiftSalaryInput] = useState("");
  const [halfShiftSalaryInput, setHalfShiftSalaryInput] = useState("");
  const [salaryEffectiveDate, setSalaryEffectiveDate] = useState(() =>
    getTodayISO()
  );
  const [salaryValidationError, setSalaryValidationError] = useState<string | null>(
    null
  );

  const schema = useMemo(
    () =>
      z.object({
        id: z.string().trim().min(2, t.employees.validation.idRequired),
        fullName: z.string().trim().min(2, t.employees.validation.nameRequired),
        phone: z
          .string()
          .trim()
          .refine(
            (v) => v === "" || /^[0-9+\-\s]{10,15}$/.test(v),
            t.employees.validation.phoneRequired
          ),
        address: z.string().trim(),
        joiningDate: z
          .string()
          .trim()
          .min(1, t.employees.validation.joiningDateRequired),
        biometricId: z
          .string()
          .trim()
          .min(2, t.employees.validation.biometricRequired),
        monthlySalary: z.coerce.number().min(0).default(0),
        status: z.enum(["Active", "Inactive"]),
        shift: z.string().optional(),
      }),
    [t]
  );

  type FormValues = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    reset,
    trigger,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      id: "",
      fullName: "",
      phone: "",
      address: "",
      joiningDate: getTodayISO(),
      biometricId: "",
      monthlySalary: 0,
      status: "Active",
      shift: settings.working.shifts[0]?.name || "General Shift (09:00 - 18:00)",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (employee) {
      reset({
        id: employee.id,
        fullName: employee.fullName,
        phone: employee.phone,
        address: employee.address,
        joiningDate: employee.joiningDate,
        biometricId: employee.biometricId,
        monthlySalary: employee.monthlySalary,
        status: employee.status,
        shift:
          employee.shift ||
          settings.working.shifts[0]?.name ||
          "General Shift (09:00 - 18:00)",
      });
      setPhotoPreview(employee.photo || "");
      setAttendanceOnly(Boolean(employee.attendanceOnly));
      setShiftAssignment(employee.shiftAssignment || "");
      setShift1SalaryInput(
        employee.shift1Salary != null ? String(employee.shift1Salary) : ""
      );
      setShift2SalaryInput(
        employee.shift2Salary != null ? String(employee.shift2Salary) : ""
      );
      setFullShiftSalaryInput(
        employee.fullShiftSalary != null ? String(employee.fullShiftSalary) : ""
      );
      setHalfShiftSalaryInput(
        employee.halfShiftSalary != null ? String(employee.halfShiftSalary) : ""
      );
      setSalaryEffectiveDate(employee.salaryEffectiveDate || getTodayISO());
      setSalaryValidationError(null);
    } else {
      reset({
        id: employeeService.getNextEmployeeId(),
        fullName: "",
        phone: "",
        address: "",
        joiningDate: getTodayISO(),
        biometricId: employeeService.getNextBiometricId(),
        monthlySalary: 0,
        status: "Active",
        shift:
          settings.working.shifts[0]?.name || "General Shift (09:00 - 18:00)",
      });
      setPhotoPreview("");
      setAttendanceOnly(false);
      setShiftAssignment("");
      setShift1SalaryInput("");
      setShift2SalaryInput("");
      setFullShiftSalaryInput("");
      setHalfShiftSalaryInput("");
      setSalaryEffectiveDate(getTodayISO());
      setSalaryValidationError(null);
    }
  }, [open, employee, reset, settings.working.shifts]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const errorFields = Object.keys(errors) as Array<keyof FormValues>;
    if (open && errorFields.length > 0) {
      void trigger(errorFields);
    }
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubmit = async (values: FormValues) => {
    try {
      setSalaryValidationError(null);
      let salaryPayload: {
        attendanceOnly?: boolean;
        shiftAssignment: "SHIFT_1" | "SHIFT_2" | "BOTH" | null;
        shift1Salary: number | null;
        shift2Salary: number | null;
        fullShiftSalary?: number | null;
        halfShiftSalary?: number | null;
        salaryEffectiveDate: string;
      } | null = null;

      const parseAmt = (raw: string): number | null => {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        const num = Number(trimmed);
        if (!Number.isFinite(num) || num < 0) return Number.NaN;
        return num;
      };

      const hasFullHalfInput =
        fullShiftSalaryInput.trim() !== "" || halfShiftSalaryInput.trim() !== "";

      if (attendanceOnly) {
        salaryPayload = {
          attendanceOnly: true,
          shiftAssignment: null,
          shift1Salary: null,
          shift2Salary: null,
          fullShiftSalary: null,
          halfShiftSalary: null,
          salaryEffectiveDate: /^\d{4}-\d{2}-\d{2}$/.test(salaryEffectiveDate)
            ? salaryEffectiveDate
            : getTodayISO(),
        };
      } else if (hasFullHalfInput && !shiftAssignment) {
        const fullAmt = parseAmt(fullShiftSalaryInput);
        const halfAmt = parseAmt(halfShiftSalaryInput);
        if (Number.isNaN(fullAmt) || Number.isNaN(halfAmt)) {
          setSalaryValidationError("Full and Half shift salaries must be valid non-negative numbers.");
          return;
        }
        if (fullAmt === null || halfAmt === null) {
          setSalaryValidationError("Enter both Full Shift (09:20–20:30) and Half Shift (09:20–13:30) salaries (₹).");
          return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(salaryEffectiveDate)) {
          setSalaryValidationError("Select a valid salary effective date.");
          return;
        }
        salaryPayload = {
          attendanceOnly: false,
          shiftAssignment: null,
          shift1Salary: null,
          shift2Salary: null,
          fullShiftSalary: fullAmt,
          halfShiftSalary: halfAmt,
          salaryEffectiveDate,
        };
      } else if (shiftAssignment || employee?.attendanceOnly) {
        const s1 = parseAmt(shift1SalaryInput);
        const s2 = parseAmt(shift2SalaryInput);
        if (Number.isNaN(s1) || Number.isNaN(s2)) {
          setSalaryValidationError("Salary amounts must be valid non-negative numbers.");
          return;
        }
        if (!shiftAssignment) {
          setSalaryValidationError("Select a shift assignment.");
          return;
        }
        if (shiftAssignment === "SHIFT_1" && s1 === null) {
          setSalaryValidationError("Enter Shift 1 daily salary (₹).");
          return;
        }
        if (shiftAssignment === "SHIFT_2" && s2 === null) {
          setSalaryValidationError("Enter Shift 2 daily salary (₹).");
          return;
        }
        if (shiftAssignment === "BOTH" && (s1 === null || s2 === null)) {
          setSalaryValidationError("Enter both Shift 1 and Shift 2 daily salaries (₹).");
          return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(salaryEffectiveDate)) {
          setSalaryValidationError("Select a valid salary effective date.");
          return;
        }
        salaryPayload = {
          attendanceOnly: false,
          shiftAssignment,
          shift1Salary: shiftAssignment === "SHIFT_2" ? null : s1,
          shift2Salary: shiftAssignment === "SHIFT_1" ? null : s2,
          salaryEffectiveDate,
        };
      }

      let saved: Employee;
      if (employee) {
        saved = employeeService.update(employee.id, {
          ...values,
          fullNameTa:
            values.fullName.trim() === employee.fullName.trim()
              ? employee.fullNameTa
              : undefined,
          photo: photoPreview,
        });
        if (salaryPayload) {
          saved = await employeeService.updateSalarySettings(saved.id, salaryPayload);
        }
        showToast(t.employees.toast.updated, "success");
      } else {
        saved = employeeService.create({
          ...values,
          photo: photoPreview,
        });
        if (salaryPayload) {
          saved = await employeeService.updateSalarySettings(saved.id, salaryPayload);
        }
        showToast(t.employees.toast.added, "success");
      }
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof Error && err.message === "DUPLICATE_ID") {
        showToast(t.employees.toast.duplicateId, "error");
      } else {
        showToast(t.employees.toast.saveFailed, "error");
      }
    }
  };

  const watchedName = watch("fullName") || t.employees.table.name;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {employee ? t.employees.editEmployee : t.employees.addEmployee}
          </DialogTitle>
          <DialogDescription>{t.employees.form.instruction}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {/* Section 1: Personal Information */}
          <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-4">
            <h4 className="text-sm font-semibold text-foreground">
              {t.employees.form.sectionBasic}
            </h4>

            <div className="flex flex-wrap items-center gap-4">
              <EmployeeAvatar
                name={watchedName}
                photo={photoPreview}
                size="lg"
              />
              <div className="space-y-2">
                <Label>{t.employees.form.photo}</Label>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-1.5 text-sm font-medium hover:bg-accent">
                    <Upload className="h-4 w-4" />
                    {t.employees.form.uploadPhoto}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {photoPreview && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPhotoPreview("")}
                    >
                      <X className="h-4 w-4" />
                      {t.employees.form.removePhoto}
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="emp-id">{t.employees.form.employeeId}</Label>
                <Input
                  id="emp-id"
                  {...register("id")}
                  disabled={Boolean(employee)}
                  placeholder="VSG066"
                />
                {errors.id && (
                  <p className="text-sm font-medium text-destructive">
                    {errors.id.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-name">{t.employees.form.fullName}</Label>
                <Input
                  id="emp-name"
                  {...register("fullName")}
                  placeholder={t.employees.form.namePlaceholder}
                />
                {errors.fullName && (
                  <p className="text-sm font-medium text-destructive">
                    {errors.fullName.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-phone">{t.employees.form.phone}</Label>
                <Input
                  id="emp-phone"
                  {...register("phone")}
                  placeholder="9842212345"
                />
                {errors.phone && (
                  <p className="text-sm font-medium text-destructive">
                    {errors.phone.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="emp-address">{t.employees.form.address}</Label>
                <Textarea
                  id="emp-address"
                  {...register("address")}
                  rows={2}
                  placeholder={t.employees.form.addressPlaceholder}
                />
                {errors.address && (
                  <p className="text-sm font-medium text-destructive">
                    {errors.address.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: Job & Biometric Details */}
          <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-4">
            <h4 className="text-sm font-semibold text-foreground">
              {t.employees.form.sectionJob}
            </h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="emp-join">
                  {t.employees.form.joiningDate}
                </Label>
                <Input
                  id="emp-join"
                  type="date"
                  {...register("joiningDate")}
                />
                {errors.joiningDate && (
                  <p className="text-sm font-medium text-destructive">
                    {errors.joiningDate.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-bio">{t.employees.form.biometricId}</Label>
                <Input
                  id="emp-bio"
                  {...register("biometricId")}
                  placeholder="BIO-1066"
                />
                {errors.biometricId && (
                  <p className="text-sm font-medium text-destructive">
                    {errors.biometricId.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Section 3: Shift Wage Policy & Status */}
          <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-4">
            <h4 className="text-sm font-semibold text-foreground">
              {t.employees.form.sectionSalary}
            </h4>
            <div className="rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs sm:text-sm">
              <p className="font-semibold text-[#3478F6]">
                {t.employees.form.wagePolicyTitle}
              </p>
              <p className="mt-0.5 text-muted-foreground">
                {t.employees.form.wagePolicyDesc}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="emp-status">{t.employees.form.status}</Label>
                <Select id="emp-status" {...register("status")}>
                  <option value="Active">{t.employees.status.Active}</option>
                  <option value="Inactive">
                    {t.employees.status.Inactive}
                  </option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-shift">{t.employees.form.shift}</Label>
                <Select id="emp-shift" {...register("shift")}>
                  {settings.working.shifts.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="border-t border-border pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-xs sm:text-sm font-semibold text-foreground">
                  Employee-Wise Shift Salary Settings (₹)
                </h5>
                {attendanceOnly ? (
                  <span className="text-xs font-semibold text-muted-foreground">
                    Attendance Only — Wage Not Applicable
                  </span>
                ) : (
                  shiftAssignment && (
                    <span className="text-xs font-semibold text-primary">
                      Daily Total:{" "}
                      ₹{(
                        (shiftAssignment !== "SHIFT_2" ? Number(shift1SalaryInput || 0) : 0) +
                        (shiftAssignment !== "SHIFT_1" ? Number(shift2SalaryInput || 0) : 0)
                      ).toLocaleString("en-IN")}
                    </span>
                  )
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="emp-wage-mode">Wage Eligibility</Label>
                <Select
                  id="emp-wage-mode"
                  value={attendanceOnly ? "ATTENDANCE_ONLY" : "SALARY_ELIGIBLE"}
                  onChange={(e) =>
                    setAttendanceOnly(e.target.value === "ATTENDANCE_ONLY")
                  }
                >
                  <option value="SALARY_ELIGIBLE">Salary Eligible</option>
                  <option value="ATTENDANCE_ONLY">
                    Attendance Only — Wage Not Applicable
                  </option>
                </Select>
              </div>
              {!attendanceOnly && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="emp-shift-assignment">Shift Assignment</Label>
                      <Select
                        id="emp-shift-assignment"
                        value={shiftAssignment}
                        onChange={(e) =>
                          setShiftAssignment(
                            e.target.value as "" | "SHIFT_1" | "SHIFT_2" | "BOTH"
                          )
                        }
                      >
                        <option value="">Factory Default / Custom Full-Half</option>
                        <option value="SHIFT_1">Shift 1 Only (09:20–17:30)</option>
                        <option value="SHIFT_2">Shift 2 Only (17:30–20:30)</option>
                        <option value="BOTH">Both Shifts (09:20–20:30)</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="emp-s1-salary">Shift 1 Salary (₹)</Label>
                      <Input
                        id="emp-s1-salary"
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="e.g. 420"
                        disabled={shiftAssignment === "SHIFT_2"}
                        value={shift1SalaryInput}
                        onChange={(e) => setShift1SalaryInput(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="emp-s2-salary">Shift 2 Salary (₹)</Label>
                      <Input
                        id="emp-s2-salary"
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="e.g. 130"
                        disabled={shiftAssignment === "SHIFT_1"}
                        value={shift2SalaryInput}
                        onChange={(e) => setShift2SalaryInput(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="emp-salary-effective">Effective Date</Label>
                      <Input
                        id="emp-salary-effective"
                        type="date"
                        value={salaryEffectiveDate}
                        onChange={(e) => setSalaryEffectiveDate(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-muted/20 p-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="emp-full-shift-salary">
                        Custom Full Shift Wage (09:20–20:30) (₹)
                      </Label>
                      <Input
                        id="emp-full-shift-salary"
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Leave blank for factory default"
                        value={fullShiftSalaryInput}
                        onChange={(e) => setFullShiftSalaryInput(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="emp-half-shift-salary">
                        Custom Half Shift Wage (09:20–13:30) (₹)
                      </Label>
                      <Input
                        id="emp-half-shift-salary"
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Leave blank for factory default"
                        value={halfShiftSalaryInput}
                        onChange={(e) => setHalfShiftSalaryInput(e.target.value)}
                      />
                    </div>
                    <p className="sm:col-span-2 text-[11px] text-muted-foreground">
                      When both Full &amp; Half Shift wages are set: Check-in ≤ 09:20, exit ≥ 20:30 = Full Shift; exit 13:30–20:29:59 = Half Shift; otherwise Pending Verification.
                    </p>
                  </div>
                </div>
              )}
              {salaryValidationError && (
                <p className="text-xs font-medium text-destructive">
                  {salaryValidationError}
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t.app.cancel}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t.app.saving : t.app.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
