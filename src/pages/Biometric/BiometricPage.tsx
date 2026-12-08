import React, { useMemo, useState } from "react";
import {
  FileText,
  Fingerprint,
  Info,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { DeviceStatusBadge } from "@/components/common/StatusBadge";
import { DeviceFormModal } from "@/components/forms/DeviceFormModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import { biometricService } from "@/services/biometricService";
import type { BiometricDevice } from "@/types";
import { formatDateTimeDDMMYYYY } from "@/utils/dateFormatter";

export const BiometricPage: React.FC = () => {
  const { t, formatText } = useLanguage();
  const { showToast } = useToast();

  const [refreshTick, setRefreshTick] = useState(0);
  const [syncingIds, setSyncingIds] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<BiometricDevice | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<BiometricDevice | null>(
    null
  );
  const [logsDevice, setLogsDevice] = useState<BiometricDevice | null>(null);

  const devices = useMemo(() => {
    void refreshTick;
    return biometricService.getDevices();
  }, [refreshTick]);

  const deviceLogs = useMemo(() => {
    void refreshTick;
    if (!logsDevice) return [];
    return biometricService.getLogs(logsDevice.deviceId);
  }, [logsDevice, refreshTick]);

  const handleSyncDevice = (device: BiometricDevice) => {
    if (device.status === "Disconnected" || device.status === "Error") {
      showToast(
        formatText(t.biometric.toast.syncDisconnected, { name: device.name }),
        "warning"
      );
      return;
    }

    setSyncingIds((prev) => [...prev, device.id]);
    setTimeout(() => {
      try {
        const res = biometricService.simulateSync(device.id);
        showToast(
          formatText(t.biometric.toast.syncSuccess, {
            count: res.syncedCount,
            name: device.name,
          }),
          "success"
        );
      } catch {
        showToast(
          formatText(t.biometric.toast.syncDisconnected, { name: device.name }),
          "warning"
        );
      } finally {
        setSyncingIds((prev) => prev.filter((id) => id !== device.id));
        setRefreshTick((v) => v + 1);
      }
    }, 750);
  };

  const handleSyncAll = () => {
    const connected = devices.filter(
      (d) => d.status === "Connected" || d.status === "Syncing"
    );
    connected.forEach((d) => handleSyncDevice(d));
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    biometricService.removeDevice(deleteTarget.id);
    showToast(t.biometric.toast.deleted, "success");
    setDeleteTarget(null);
    setRefreshTick((v) => v + 1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.biometric.title}
        subtitle={t.biometric.subtitle}
        actions={
          <>
            <Button variant="outline" size="lg" onClick={handleSyncAll}>
              <RefreshCw className="h-5 w-5" />
              {t.biometric.syncAllDevices}
            </Button>
            <Button
              size="lg"
              onClick={() => {
                setEditingDevice(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-5 w-5" />
              {t.biometric.addDevice}
            </Button>
          </>
        }
      />

      {/* Explicit Demo / Simulation Banner */}
      <div className="flex items-start gap-3.5 rounded-2xl border border-blue-200 bg-blue-50/90 p-4 text-blue-950 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-100">
        <Info className="mt-0.5 h-6 w-6 shrink-0 text-blue-600 dark:text-blue-400" />
        <div>
          <p className="text-base font-bold">
            {t.biometric.simulationBannerTitle}
          </p>
          <p className="mt-0.5 text-sm leading-relaxed opacity-90">
            {t.biometric.simulationBannerDesc}
          </p>
        </div>
      </div>

      {/* Devices List */}
      {devices.length === 0 ? (
        <EmptyState
          icon={Fingerprint}
          title={t.app.noData}
          actionLabel={t.biometric.addDevice}
          onAction={() => {
            setEditingDevice(null);
            setFormOpen(true);
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {devices.map((dev) => {
            const isSyncing = syncingIds.includes(dev.id);
            const displayStatus = isSyncing ? "Syncing" : dev.status;

            return (
              <Card key={dev.id}>
                <CardContent className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <Fingerprint className="h-6 w-6" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-foreground">
                          {dev.name}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {dev.location}
                        </p>
                      </div>
                    </div>
                    <DeviceStatusBadge status={displayStatus} />
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/40 p-3.5 text-sm sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {t.biometric.table.model}
                      </p>
                      <p className="font-semibold">{dev.model}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {t.biometric.table.ipAddress}
                      </p>
                      <p className="font-semibold">{dev.ipAddress}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {t.biometric.table.deviceId}
                      </p>
                      <p className="font-semibold">{dev.deviceId}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {t.biometric.table.totalPunchRecords}
                      </p>
                      <p className="font-bold text-primary">
                        {dev.totalPunchRecords.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>

                  <p className="text-sm text-muted-foreground">
                    {t.biometric.table.lastSync}:{" "}
                    <strong className="text-foreground">
                      {formatDateTimeDDMMYYYY(dev.lastSync)}
                    </strong>
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      variant="default"
                      size="sm"
                      disabled={isSyncing}
                      onClick={() => handleSyncDevice(dev)}
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`}
                      />
                      {t.biometric.syncAttendance}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setLogsDevice(dev)}
                    >
                      <FileText className="h-4 w-4" />
                      {t.biometric.viewLogs}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditingDevice(dev);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                      {t.app.edit}
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleteTarget(dev)}
                    >
                      <Trash2 className="h-4 w-4" />
                      {t.app.delete}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Device Modal */}
      <DeviceFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        device={editingDevice}
        onSaved={() => setRefreshTick((v) => v + 1)}
      />

      {/* Simulated Punch Logs Modal */}
      <Dialog
        open={Boolean(logsDevice)}
        onOpenChange={(open) => {
          if (!open) setLogsDevice(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {t.biometric.logsModal.title} — {logsDevice?.name}
            </DialogTitle>
            <DialogDescription>
              {t.biometric.logsModal.subtitle} ({logsDevice?.deviceId})
            </DialogDescription>
          </DialogHeader>

          {deviceLogs.length === 0 ? (
            <EmptyState title={t.biometric.logsModal.noLogs} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.biometric.logsModal.biometricId}</TableHead>
                  <TableHead>{t.biometric.logsModal.employeeName}</TableHead>
                  <TableHead>{t.biometric.logsModal.punchTime}</TableHead>
                  <TableHead>{t.biometric.logsModal.punchType}</TableHead>
                  <TableHead>{t.biometric.logsModal.verifyMode}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deviceLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-semibold">
                      {log.biometricId}
                    </TableCell>
                    <TableCell className="font-medium">
                      {log.employeeName} ({log.employeeId})
                    </TableCell>
                    <TableCell>{log.punchTime}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          log.punchType === "IN" ? "success" : "secondary"
                        }
                      >
                        {log.punchType}
                      </Badge>
                    </TableCell>
                    <TableCell>{log.verifyMode}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t.biometric.deleteTitle}
        description={
          deleteTarget
            ? formatText(t.biometric.deleteMessage, {
                name: deleteTarget.name,
                id: deleteTarget.deviceId,
              })
            : ""
        }
        confirmLabel={t.app.delete}
        variant="destructive"
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};

