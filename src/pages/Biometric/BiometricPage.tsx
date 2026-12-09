import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  FileText,
  Fingerprint,
  Pencil,
  RefreshCw,
  Router,
  Search,
  Upload,
} from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { DeviceStatusBadge } from "@/components/common/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLanguage } from "@/hooks/useLanguage";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useToast } from "@/hooks/useToast";
import { biometricService } from "@/services/biometricService";
import type { BiometricDevice } from "@/types";
import { formatDateTimeDDMMYYYY } from "@/utils/dateFormatter";
import { matchesNameSearch } from "@/utils/tamilNames";

const DeviceFormModal = lazy(() =>
  import("@/components/forms/DeviceFormModal").then((m) => ({
    default: m.DeviceFormModal,
  }))
);

export const BiometricPage: React.FC = () => {
  const { t, formatText, translateName, translateDeviceName, translateAddress } = useLanguage();
  const { showToast } = useToast();
  const isSmUp = useMediaQuery("(min-width: 640px)");

  const [refreshTick, setRefreshTick] = useState(0);
  const [syncingIds, setSyncingIds] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<BiometricDevice | null>(
    null
  );
  const [logsDevice, setLogsDevice] = useState<BiometricDevice | null>(null);
  const [logSearch, setLogSearch] = useState("");
  const [routerIpInput, setRouterIpInput] = useState(() =>
    biometricService.getRouterIp()
  );
  const [detectingRouter, setDetectingRouter] = useState(false);
  const [autoSync, setAutoSync] = useState(() =>
    biometricService.getAutoSyncEnabled()
  );
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importing, setImporting] = useState(false);

  const devices = useMemo(() => {
    void refreshTick;
    return biometricService.getDevices();
  }, [refreshTick]);

  useEffect(() => {
    if (!autoSync) return;
    const interval = setInterval(() => {
      const connected = biometricService
        .getDevices()
        .filter((d) => d.status === "Connected");
      for (const dev of connected) {
        try {
          biometricService.simulateSync(dev.id);
        } catch {
          // ignore
        }
      }
      setRefreshTick((v) => v + 1);
    }, 30000);
    return () => clearInterval(interval);
  }, [autoSync]);

  const savedRouterIp = useMemo(() => {
    void refreshTick;
    return biometricService.getRouterIp();
  }, [refreshTick]);

  const handleSaveRouterIp = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updatedIp = biometricService.setRouterIp(routerIpInput);
      setRouterIpInput(updatedIp);
      setRefreshTick((v) => v + 1);
      showToast(t.biometric.routerUpdated, "success");
    } catch {
      showToast(t.biometric.invalidRouterIp, "error");
    }
  };

  const handleDetectRouter = async () => {
    setDetectingRouter(true);
    try {
      const info = await biometricService.detectRouterFromBackend();
      const updatedIp = biometricService.setRouterIp(info.suggestedRouterIp);
      setRouterIpInput(updatedIp);
      setRefreshTick((v) => v + 1);
      showToast(
        formatText(t.biometric.routerDetected, { ip: updatedIp }),
        "success"
      );
    } catch {
      showToast(t.biometric.routerDetectFailed, "warning");
    } finally {
      setDetectingRouter(false);
    }
  };

  const deviceLogs = useMemo(() => {
    void refreshTick;
    if (!logsDevice) return [];
    return biometricService.getLogs(logsDevice.deviceId);
  }, [logsDevice, refreshTick]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return deviceLogs;
    return deviceLogs.filter(
      (log) =>
        matchesNameSearch(log.employeeName, q) ||
        log.employeeId.toLowerCase().includes(q) ||
        log.biometricId.toLowerCase().includes(q)
    );
  }, [deviceLogs, logSearch]);

  const handleSyncDevice = (device: BiometricDevice) => {
    if (device.status === "Disconnected" || device.status === "Error") {
      showToast(
        formatText(t.biometric.toast.syncDisconnected, {
          name: translateDeviceName(device.name),
        }),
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
            name: translateDeviceName(device.name),
          }),
          "success"
        );
      } catch {
        showToast(
          formatText(t.biometric.toast.syncDisconnected, {
            name: translateDeviceName(device.name),
          }),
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.biometric.title}
        actions={
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <label className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs sm:text-sm font-medium cursor-pointer">
              <Switch
                checked={autoSync}
                onCheckedChange={(checked) => {
                  biometricService.setAutoSyncEnabled(checked);
                  setAutoSync(checked);
                }}
              />
              <span>{t.biometric.autoSyncLabel}</span>
            </label>
            <Button
              variant="outline"
              size="lg"
              className="flex-1 sm:flex-none"
              onClick={() => setImportModalOpen(true)}
            >
              <Upload className="h-4 w-4 shrink-0" />
              {t.biometric.importLogsBtn}
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="flex-1 sm:flex-none"
              onClick={handleSyncAll}
            >
              <RefreshCw className="h-5 w-5 shrink-0" />
              {t.biometric.syncAttendance}
            </Button>
          </div>
        }
      />

      {/* Router IP Configuration */}
      <Card>
        <CardContent className="p-4 sm:p-5">
          <form
            onSubmit={handleSaveRouterIp}
            className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Router className="h-4 w-4 text-muted-foreground shrink-0" />
                <Label htmlFor="router-ip-input" className="text-sm font-bold">
                  {t.biometric.routerConfigTitle}
                </Label>
                <Badge variant="outline" className="text-xs">
                  {t.biometric.routerIpLabel}: {savedRouterIp}
                </Badge>
              </div>
              <p className="break-words text-xs text-muted-foreground">
                {t.biometric.routerConfigDesc}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <Input
                id="router-ip-input"
                value={routerIpInput}
                onChange={(e) => setRouterIpInput(e.target.value)}
                placeholder="192.168.1.1"
                className="sm:w-44"
              />
              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:flex gap-2">
                <Button type="submit" size="default" className="w-full sm:w-auto px-3 sm:px-4 text-xs sm:text-sm">
                  {t.biometric.applyRouterIp}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  className="w-full sm:w-auto px-3 sm:px-4 text-xs sm:text-sm"
                  disabled={detectingRouter}
                  onClick={() => void handleDetectRouter()}
                >
                  <RefreshCw
                    className={`h-4 w-4 shrink-0 ${detectingRouter ? "animate-spin" : ""}`}
                  />
                  {t.biometric.detectRouter}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Single ESSL Device Card */}
      <div className="grid grid-cols-1 gap-4">
        {devices.map((dev) => {
            const isSyncing = syncingIds.includes(dev.id);
            const displayStatus = isSyncing ? "Syncing" : dev.status;

            return (
              <Card key={dev.id}>
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
                        <Fingerprint className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words text-base font-semibold leading-snug text-foreground">
                          {translateDeviceName(dev.name)}
                        </h3>
                        <p className="break-words text-xs sm:text-sm text-muted-foreground">
                          {translateAddress(dev.location)}
                        </p>
                      </div>
                    </div>
                    <DeviceStatusBadge status={displayStatus} />
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 text-xs sm:text-sm sm:grid-cols-4">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">
                        {t.biometric.table.model}
                      </p>
                      <p className="break-words font-semibold">{dev.model}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">
                        {t.biometric.table.ipAddress}
                      </p>
                      <p className="break-words font-semibold">{dev.ipAddress}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">
                        {t.biometric.table.deviceId}
                      </p>
                      <p className="break-words font-semibold">{dev.deviceId}</p>
                    </div>
                    <div className="min-w-0">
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

                  <div className="grid grid-cols-1 min-[390px]:grid-cols-2 min-[480px]:grid-cols-3 gap-2 pt-1 sm:flex sm:flex-wrap">
                    <Button
                      variant="default"
                      size="sm"
                      className="min-h-[42px] px-3 text-xs min-[390px]:text-sm"
                      disabled={isSyncing}
                      onClick={() => handleSyncDevice(dev)}
                    >
                      <RefreshCw
                        className={`h-4 w-4 shrink-0 ${isSyncing ? "animate-spin" : ""}`}
                      />
                      {t.biometric.syncAttendance}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-[42px] px-3 text-xs min-[390px]:text-sm"
                      onClick={() => setLogsDevice(dev)}
                    >
                      <FileText className="h-4 w-4 shrink-0" />
                      {t.biometric.viewLogs}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="min-h-[42px] px-3 text-xs min-[390px]:text-sm min-[390px]:col-span-2 min-[480px]:col-span-1"
                      onClick={() => {
                        setEditingDevice(dev);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil className="h-4 w-4 shrink-0" />
                      {t.app.edit}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

      {/* Edit Single Device Modal (lazily loaded on open) */}
      {formOpen && (
        <Suspense fallback={null}>
          <DeviceFormModal
            open={formOpen}
            onOpenChange={setFormOpen}
            device={editingDevice}
            onSaved={() => setRefreshTick((v) => v + 1)}
          />
        </Suspense>
      )}

      {/* Simulated Punch Logs Modal */}
      <Dialog
        open={Boolean(logsDevice)}
        onOpenChange={(open) => {
          if (!open) {
            setLogsDevice(null);
            setLogSearch("");
          }
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {t.biometric.logsModal.title} —{" "}
              {logsDevice ? translateDeviceName(logsDevice.name) : ""}
            </DialogTitle>
            <DialogDescription>
              {t.biometric.logsModal.subtitle} ({logsDevice?.deviceId})
            </DialogDescription>
          </DialogHeader>

          {deviceLogs.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder={t.app.searchPlaceholder}
                  className="pl-9"
                />
              </div>
              <span className="text-xs font-medium text-muted-foreground">
                {formatText(t.employees.totalShowing, {
                  count: filteredLogs.length,
                  total: deviceLogs.length,
                })}
              </span>
            </div>
          )}

          {filteredLogs.length === 0 ? (
            <EmptyState title={t.biometric.logsModal.noLogs} />
          ) : isSmUp ? (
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
                {filteredLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-semibold">
                      {log.biometricId}
                    </TableCell>
                    <TableCell className="font-medium">
                      {translateName(log.employeeName)} ({log.employeeId})
                    </TableCell>
                    <TableCell>{log.punchTime}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          log.punchType === "IN" ? "success" : "secondary"
                        }
                      >
                        {t.biometric.logsModal.punchTypes[log.punchType] ||
                          log.punchType}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {t.biometric.logsModal.verifyModes[
                        log.verifyMode as keyof typeof t.biometric.logsModal.verifyModes
                      ] || log.verifyMode}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            /* Mobile Punch Log Cards */
            <div className="space-y-2.5">
              {filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg border border-border bg-muted/20 p-3 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words text-sm font-bold text-foreground">
                      {translateName(log.employeeName)} ({log.employeeId})
                    </span>
                    <Badge
                      variant={log.punchType === "IN" ? "success" : "secondary"}
                    >
                      {t.biometric.logsModal.punchTypes[log.punchType] ||
                        log.punchType}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {log.biometricId} •{" "}
                      {t.biometric.logsModal.verifyModes[
                        log.verifyMode as keyof typeof t.biometric.logsModal.verifyModes
                      ] || log.verifyMode}
                    </span>
                    <span className="font-semibold text-foreground">
                      {log.punchTime}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* eSSL Attendance Export (.dat / .csv) Import Modal */}
      <Dialog open={importModalOpen} onOpenChange={setImportModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t.biometric.importModalTitle}</DialogTitle>
            <DialogDescription>
              {t.biometric.importModalDesc}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted/40 px-3.5 py-2 text-xs sm:text-sm font-medium hover:bg-accent">
              <Upload className="h-4 w-4" />
              <span>{t.biometric.chooseExportFile}</span>
              <input
                type="file"
                accept=".dat,.txt,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === "string") {
                      setImportText(reader.result);
                    }
                  };
                  reader.readAsText(file);
                }}
              />
            </label>
            <Textarea
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={"VSG001,2026-12-09 08:45:00\nVSG001,2026-12-09 20:35:00"}
              className="font-mono text-xs"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setImportModalOpen(false)}
            >
              {t.app.cancel}
            </Button>
            <Button
              disabled={importing || !importText.trim()}
              onClick={async () => {
                setImporting(true);
                try {
                  const res = await biometricService.importEsslLogText(
                    importText,
                    devices[0]?.deviceId
                  );
                  showToast(
                    formatText(t.biometric.importSuccess, {
                      punches: res.importedPunches,
                      days: res.processedDays,
                    }),
                    "success"
                  );
                  setImportText("");
                  setImportModalOpen(false);
                  setRefreshTick((v) => v + 1);
                } catch {
                  showToast(t.biometric.importFailed, "error");
                } finally {
                  setImporting(false);
                }
              }}
            >
              {t.biometric.importProcessBtn}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

