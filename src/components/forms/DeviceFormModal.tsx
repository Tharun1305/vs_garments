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
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import {
  biometricService,
  doesIpMatchRouter,
  resolveConnectionStatus,
} from "@/services/biometricService";
import type { BiometricDevice } from "@/types";

interface DeviceFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  device?: BiometricDevice | null;
  onSaved: () => void;
}

export const DeviceFormModal: React.FC<DeviceFormModalProps> = ({
  open,
  onOpenChange,
  device,
  onSaved,
}) => {
  const { t, formatText } = useLanguage();
  const { showToast } = useToast();
  const routerIp = biometricService.getRouterIp();

  const schema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(2, t.biometric.validation.nameRequired),
        model: z.string().trim().min(2, t.biometric.validation.modelRequired),
        ipAddress: z
          .string()
          .trim()
          .regex(
            /^(\d{1,3}\.){3}\d{1,3}$/,
            t.biometric.validation.ipRequired
          ),
        deviceId: z
          .string()
          .trim()
          .min(2, t.biometric.validation.deviceIdRequired),
        location: z.string().trim().min(2, t.app.required),
        status: z.enum(["Connected", "Disconnected", "Syncing", "Error"]),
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
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      model: "eSSL X990",
      ipAddress: "192.168.1.205",
      deviceId: "ESSL-VSG-05",
      location: "",
      status: "Connected",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (device) {
      reset({
        name: device.name,
        model: device.model,
        ipAddress: device.ipAddress,
        deviceId: device.deviceId,
        location: device.location,
        status: device.status,
      });
    } else {
      reset({
        name: "",
        model: "eSSL X990",
        ipAddress: "192.168.1.205",
        deviceId: `ESSL-VSG-0${biometricService.getDevices().length + 1}`,
        location: "",
        status: "Connected",
      });
    }
  }, [open, device, reset]);

  useEffect(() => {
    const errorFields = Object.keys(errors) as Array<keyof FormValues>;
    if (open && errorFields.length > 0) {
      void trigger(errorFields);
    }
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps

  const watchedIp = watch("ipAddress") || "";
  const liveStatus = resolveConnectionStatus(watchedIp, routerIp);
  const ipMatches = doesIpMatchRouter(watchedIp, routerIp);

  const onSubmit = (values: FormValues) => {
    const payload = {
      ...values,
      status: resolveConnectionStatus(values.ipAddress, routerIp),
    };
    if (device) {
      biometricService.updateDevice(device.id, payload);
      showToast(t.biometric.toast.updated, "success");
    } else {
      biometricService.createDevice(payload);
      showToast(t.biometric.toast.added, "success");
    }
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {device ? t.biometric.editDevice : t.biometric.addDevice}
          </DialogTitle>
          <DialogDescription>
            {formatText(t.biometric.form.instruction, { routerIp })}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="dev-name">{t.biometric.form.deviceName}</Label>
              <Input
                id="dev-name"
                {...register("name")}
                placeholder={t.biometric.form.namePlaceholder}
              />
              {errors.name && (
                <p className="text-sm text-destructive">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dev-model">{t.biometric.form.model}</Label>
              <Input
                id="dev-model"
                {...register("model")}
                placeholder="eSSL X990 / MB160"
              />
              {errors.model && (
                <p className="text-sm text-destructive">
                  {errors.model.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dev-ip">{t.biometric.form.ipAddress}</Label>
              <Input
                id="dev-ip"
                {...register("ipAddress")}
                placeholder="192.168.1.205"
              />
              {errors.ipAddress && (
                <p className="text-sm text-destructive">
                  {errors.ipAddress.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dev-id">{t.biometric.form.deviceId}</Label>
              <Input
                id="dev-id"
                {...register("deviceId")}
                placeholder="ESSL-VSG-05"
              />
              {errors.deviceId && (
                <p className="text-sm text-destructive">
                  {errors.deviceId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dev-loc">{t.biometric.form.location}</Label>
              <Input
                id="dev-loc"
                {...register("location")}
                placeholder={t.biometric.form.locationPlaceholder}
              />
              {errors.location && (
                <p className="text-sm text-destructive">
                  {errors.location.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>{t.biometric.form.status}</Label>
              <div
                className={`flex min-h-[40px] items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                  ipMatches
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
                }`}
              >
                <span>{t.biometric.statuses[liveStatus]}</span>
                <span className="text-xs opacity-80">{routerIp}</span>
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
            <Button type="submit">{t.app.save}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
