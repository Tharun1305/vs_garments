import React, { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import { leaveService } from "@/services/leaveService";
import type { Employee } from "@/types";
import { calculateDaysInclusive, getTodayISO } from "@/utils/dateFormatter";

interface LeaveRequestModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  onSaved: () => void;
}

export const LeaveRequestModal: React.FC<LeaveRequestModalProps> = ({
  open,
  onOpenChange,
  employees,
  onSaved,
}) => {
  const { t, translateDept } = useLanguage();
  const { showToast } = useToast();

  const schema = useMemo(
    () =>
      z.object({
        employeeId: z.string().min(1, t.app.required),
        leaveType: z.enum([
          "Casual Leave",
          "Sick Leave",
          "Earned Leave",
          "Emergency Leave",
          "Unpaid Leave",
        ]),
        fromDate: z.string().min(1, t.app.required),
        toDate: z.string().min(1, t.app.required),
        reason: z.string().trim().min(3, t.app.required),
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
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      employeeId: activeEmployees[0]?.id || "",
      leaveType: "Casual Leave",
      fromDate: getTodayISO(),
      toDate: getTodayISO(),
      reason: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      employeeId: activeEmployees[0]?.id || "",
      leaveType: "Casual Leave",
      fromDate: getTodayISO(),
      toDate: getTodayISO(),
      reason: "",
    });
  }, [open, activeEmployees, reset]);

  const fromDate = watch("fromDate");
  const toDate = watch("toDate");
  const days = calculateDaysInclusive(fromDate, toDate);

  const onSubmit = (values: FormValues) => {
    leaveService.create(values);
    showToast(t.leave.toast.created, "success");
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t.leave.applyLeave}</DialogTitle>
          <DialogDescription>{t.leave.form.instruction}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="lv-emp">{t.leave.form.employee}</Label>
            <Select id="lv-emp" {...register("employeeId")}>
              {activeEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.id} - {emp.fullName} ({translateDept(emp.department)})
                </option>
              ))}
            </Select>
            {errors.employeeId && (
              <p className="text-sm text-destructive">
                {errors.employeeId.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lv-type">{t.leave.form.leaveType}</Label>
            <Select id="lv-type" {...register("leaveType")}>
              <option value="Casual Leave">
                {t.leave.leaveTypes["Casual Leave"]}
              </option>
              <option value="Sick Leave">
                {t.leave.leaveTypes["Sick Leave"]}
              </option>
              <option value="Earned Leave">
                {t.leave.leaveTypes["Earned Leave"]}
              </option>
              <option value="Emergency Leave">
                {t.leave.leaveTypes["Emergency Leave"]}
              </option>
              <option value="Unpaid Leave">
                {t.leave.leaveTypes["Unpaid Leave"]}
              </option>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lv-from">{t.leave.form.fromDate}</Label>
              <Input id="lv-from" type="date" {...register("fromDate")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lv-to">{t.leave.form.toDate}</Label>
              <Input id="lv-to" type="date" {...register("toDate")} />
            </div>
          </div>

          <div className="rounded-xl bg-accent/60 px-4 py-2.5 text-sm font-semibold text-accent-foreground">
            {t.leave.card.duration}: {days} {t.app.days}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lv-reason">{t.leave.form.reason}</Label>
            <Textarea
              id="lv-reason"
              rows={3}
              placeholder={t.leave.form.reasonPlaceholder}
              {...register("reason")}
            />
            {errors.reason && (
              <p className="text-sm text-destructive">
                {errors.reason.message}
              </p>
            )}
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

