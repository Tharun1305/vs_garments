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
  const { t, translateDept, translateDesignation } = useLanguage();
  const { showToast } = useToast();
  const settings = settingsService.get();
  const [photoPreview, setPhotoPreview] = useState<string>("");

  const schema = useMemo(
    () =>
      z.object({
        id: z.string().trim().min(2, t.employees.validation.idRequired),
        fullName: z.string().trim().min(2, t.employees.validation.nameRequired),
        phone: z
          .string()
          .trim()
          .regex(/^[0-9+\-\s]{10,15}$/, t.employees.validation.phoneRequired),
        address: z.string().trim().min(3, t.employees.validation.addressRequired),
        department: z
          .string()
          .trim()
          .min(1, t.employees.validation.departmentRequired),
        designation: z
          .string()
          .trim()
          .min(1, t.employees.validation.designationRequired),
        joiningDate: z
          .string()
          .trim()
          .min(1, t.employees.validation.joiningDateRequired),
        biometricId: z
          .string()
          .trim()
          .min(2, t.employees.validation.biometricRequired),
        monthlySalary: z.coerce
          .number()
          .min(1, t.employees.validation.salaryRequired),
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
      department: settings.employee.departments[0] || "Stitching",
      designation: settings.employee.designations[0] || "Tailor / Sewing Operator",
      joiningDate: getTodayISO(),
      biometricId: "",
      monthlySalary: 14500,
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
        department: employee.department,
        designation: employee.designation,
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
    } else {
      reset({
        id: employeeService.getNextEmployeeId(),
        fullName: "",
        phone: "",
        address: "",
        department: settings.employee.departments[1] || "Stitching",
        designation:
          settings.employee.designations[0] || "Tailor / Sewing Operator",
        joiningDate: getTodayISO(),
        biometricId: employeeService.getNextBiometricId(),
        monthlySalary: 14500,
        status: "Active",
        shift:
          settings.working.shifts[0]?.name || "General Shift (09:00 - 18:00)",
      });
      setPhotoPreview("");
    }
  }, [open, employee, reset, settings.employee.departments, settings.employee.designations, settings.working.shifts]);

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

  const onSubmit = (values: FormValues) => {
    try {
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
        showToast(t.employees.toast.updated, "success");
      } else {
        saved = employeeService.create({
          ...values,
          photo: photoPreview,
        });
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
                <Label htmlFor="emp-dept">{t.employees.form.department}</Label>
                <Select id="emp-dept" {...register("department")}>
                  <option value="">{t.employees.form.selectDepartment}</option>
                  {settings.employee.departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {translateDept(dept)}
                    </option>
                  ))}
                </Select>
                {errors.department && (
                  <p className="text-sm font-medium text-destructive">
                    {errors.department.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="emp-desig">
                  {t.employees.form.designation}
                </Label>
                <Select id="emp-desig" {...register("designation")}>
                  <option value="">
                    {t.employees.form.selectDesignation}
                  </option>
                  {settings.employee.designations.map((desig) => (
                    <option key={desig} value={desig}>
                      {translateDesignation(desig)}
                    </option>
                  ))}
                </Select>
                {errors.designation && (
                  <p className="text-sm font-medium text-destructive">
                    {errors.designation.message}
                  </p>
                )}
              </div>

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

          {/* Section 3: Salary & Status */}
          <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-4">
            <h4 className="text-sm font-semibold text-foreground">
              {t.employees.form.sectionSalary}
            </h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="emp-salary">
                  {t.employees.form.monthlySalary}
                </Label>
                <Input
                  id="emp-salary"
                  type="number"
                  min={0}
                  step={100}
                  {...register("monthlySalary")}
                />
                {errors.monthlySalary && (
                  <p className="text-sm font-medium text-destructive">
                    {errors.monthlySalary.message}
                  </p>
                )}
              </div>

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
