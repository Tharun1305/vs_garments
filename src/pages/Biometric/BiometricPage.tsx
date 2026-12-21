import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  FileText,
  Fingerprint,
  Pencil,
  RefreshCw,
  Router,
  Search,
  Upload,
  Users,
  Wifi,
  WifiOff,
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
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { employeeService } from "@/services/employeeService";
import { hrmsHydrationService } from "@/services/hrmsHydrationService";
import type { BiometricDevice, BiometricDeviceUserRow } from "@/types";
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
  const [testingConnection, setTestingConnection] = useState(false);
  const [liveStatus, setLiveStatus] = useState<{
    connected: boolean;
    latencyMs?: number;
    userCounts?: number;
    logCounts?: number;
    serialNumber?: string;
    deviceTime?: string;
    laptopTimeIst?: string;
    clockDriftSeconds?: number | null;
    clockDriftWarning?: boolean;
    duplicateCount?: number;
    unmappedCount?: number;
    totalStoredPunches?: number;
    latestDevicePunchAt?: string | null;
    latestDbPunchAt?: string | null;
    reconciliationStatus?: string;
    ntpStatus?: string;
    mappedEmployees?: number;
    unmappedIds?: string[];
    error?: string;
    hint?: string;
    pendingQueueCount?: number;
    lastSyncAt?: string | null;
    delayed?: boolean;
  } | null>(null);
  const [apiStatus, setApiStatus] = useState<{
    state: "checking" | "connected" | "error";
    message?: string;
  }>({ state: "checking" });
  const [deviceUsersError, setDeviceUsersError] = useState<string | null>(null);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(true);
  const [deviceUsersData, setDeviceUsersData] = useState<{
    mapped: BiometricDeviceUserRow[];
    unmapped: BiometricDeviceUserRow[];
    summary: { total: number; mapped: number; unmapped: number; inactive: number };
  }>({ mapped: [], unmapped: [], summary: { total: 0, mapped: 0, unmapped: 0, inactive: 0 } });
  const [mappingSelections, setMappingSelections] = useState<Record<number, string>>({});
  const [mappingBusyId, setMappingBusyId] = useState<number | null>(null);
  const [editingNameUser, setEditingNameUser] = useState<BiometricDeviceUserRow | null>(null);
  const [editNameValue, setEditNameValue] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [registeringAll, setRegisteringAll] = useState(false);

  const allEmployees = useMemo(() => {
    void refreshTick;
    return employeeService.getAll();
  }, [refreshTick]);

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

  const handleTestLiveConnection = async (ip: string, silent = false) => {
    setTestingConnection(true);
    try {
      const res = await biometricService.testLiveDeviceConnection(ip);
      setApiStatus({ state: "connected" });
      setLiveStatus((prev) => ({
        ...prev,
        ...res,
        serialNumber: res.serialNumber || prev?.serialNumber,
        deviceTime: res.deviceTime || prev?.deviceTime,
        userCounts: res.userCounts ?? prev?.userCounts,
        logCounts: res.logCounts ?? prev?.logCounts,
      }));
      if (!silent) {
        if (res.connected) {
          showToast(
            `eSSL Connected (${res.latencyMs}ms) • ${res.userCounts} Users • ${res.logCounts?.toLocaleString("en-IN")} Logs`,
            "success"
          );
        } else {
          showToast(res.error || "eSSL device not reachable", "warning");
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Backend biometric API request failed";
      setApiStatus({ state: "error", message: msg });
      setLiveStatus((prev) => ({
        ...prev,
        connected: false,
        error: msg,
      }));
      if (!silent) {
        showToast(msg, "error");
      }
    } finally {
      setTestingConnection(false);
    }
  };

  const refreshAgentStatus = async () => {
    setLoadingUsers(true);
    const [statusResult, usersResult] = await Promise.allSettled([
      biometricService.getSyncAgentStatus(),
      biometricService.getDeviceUsers(),
    ]);

    if (statusResult.status === "fulfilled") {
      setApiStatus({ state: "connected" });
      const tel = statusResult.value.agentTelemetry;
      if (tel && (tel.lastAttemptAt || tel.lastSyncAt)) {
        const refTime = tel.lastSyncAt ? Date.parse(tel.lastSyncAt) : 0;
        const delayed = refTime > 0 ? Date.now() - refTime > 5 * 60 * 1000 : false;
        const agentOnline = Boolean(tel.agentOnline);
        const deviceReachable = Boolean(tel.deviceReachable ?? (agentOnline && tel.deviceConnected));
        setLiveStatus((prev) => ({
          ...prev,
          connected: deviceReachable,
          serialNumber: tel.serialNumber || prev?.serialNumber,
          deviceTime: tel.deviceTime || prev?.deviceTime,
          laptopTimeIst: tel.laptopTimeIst || prev?.laptopTimeIst,
          clockDriftSeconds: tel.clockDriftSeconds ?? prev?.clockDriftSeconds,
          clockDriftWarning: tel.clockDriftWarning,
          duplicateCount: tel.duplicateCount,
          unmappedCount: tel.unmappedCount,
          totalStoredPunches: tel.totalStoredPunches,
          latestDevicePunchAt: tel.latestDevicePunchAt ?? prev?.latestDevicePunchAt,
          latestDbPunchAt: tel.latestDbPunchAt ?? prev?.latestDbPunchAt,
          reconciliationStatus: tel.reconciliationStatus,
          ntpStatus: tel.ntpStatus,
          userCounts: tel.userCounts ?? prev?.userCounts,
          logCounts: tel.logCounts ?? prev?.logCounts,
          pendingQueueCount: tel.pendingQueueCount,
          lastSyncAt: tel.lastSyncAt,
          delayed,
          error: !agentOnline
            ? "Local eSSL Agent Offline — Start the agent on the factory laptop."
            : !deviceReachable
              ? tel.lastError || "Agent Online — Biometric Device Unreachable."
              : tel.lastError || undefined,
        }));
      }
    } else {
      const err = statusResult.reason;
      setApiStatus({
        state: "error",
        message: err instanceof Error ? err.message : "Failed to reach backend biometric API",
      });
    }

    if (usersResult.status === "fulfilled") {
      setDeviceUsersData(usersResult.value);
      setDeviceUsersError(null);
      setApiStatus({ state: "connected" });
    } else {
      const err = usersResult.reason;
      const msg = err instanceof Error ? err.message : "Failed to load stored biometric users";
      setDeviceUsersError(msg);
      if (statusResult.status === "rejected") {
        setApiStatus({ state: "error", message: msg });
      }
    }
    setLoadingUsers(false);
  };

  const handleLinkDeviceUser = async (rowId: number) => {
    const empId = mappingSelections[rowId];
    if (!empId) return;
    setMappingBusyId(rowId);
    try {
      const res = await biometricService.mapDeviceUser(rowId, empId);
      showToast(
        `Linked device user to ${empId}${res.relinkedPunches ? ` (${res.relinkedPunches} punches relinked)` : ""}`,
        "success"
      );
      await hrmsHydrationService.hydrateFromBackend().catch(() => undefined);
      await refreshAgentStatus();
    } catch {
      showToast("Failed to link device user", "error");
    } finally {
      setMappingBusyId(null);
    }
  };

  const handleRegisterDeviceUser = async (u: BiometricDeviceUserRow) => {
    setMappingBusyId(u.id);
    try {
      const res = await biometricService.registerDeviceUser(u.id);
      showToast(
        `Registered ${res.matchedEmployeeId} for PIN #${u.biometricPin}${res.relinkedPunches ? ` (${res.relinkedPunches} punch(es) linked)` : ""}`,
        "success"
      );
      await hrmsHydrationService.hydrateFromBackend().catch(() => undefined);
      await refreshAgentStatus();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to register employee",
        "error"
      );
    } finally {
      setMappingBusyId(null);
    }
  };

  const handleRegisterAllUnmapped = async () => {
    setRegisteringAll(true);
    try {
      const res = await biometricService.registerAllUnmappedDeviceUsers();
      showToast(
        `Registered & linked ${res.registeredCount} device user(s)`,
        "success"
      );
      await hrmsHydrationService.hydrateFromBackend().catch(() => undefined);
      await refreshAgentStatus();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Bulk registration failed",
        "error"
      );
    } finally {
      setRegisteringAll(false);
    }
  };

  const openEditNameModal = (u: BiometricDeviceUserRow) => {
    setEditingNameUser(u);
    setEditNameValue(u.adminDisplayName || u.deviceName || "");
  };

  const handleSaveUserName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNameUser) return;
    const trimmed = editNameValue.trim();
    if (!trimmed) {
      showToast("Please enter a valid employee name", "error");
      return;
    }
    setSavingName(true);
    try {
      await biometricService.updateDeviceUserName(editingNameUser.id, trimmed);
      showToast(
        `Saved name "${trimmed}" for PIN ${editingNameUser.biometricPin} (Pending sync to eSSL X2008)`,
        "success"
      );
      setEditingNameUser(null);
      await refreshAgentStatus();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to update employee name",
        "error"
      );
    } finally {
      setSavingName(false);
    }
  };

  const adminDeviceUsers = useMemo(
    () =>
      [...deviceUsersData.mapped, ...deviceUsersData.unmapped].filter(
        (u) => u.privilege !== 0
      ),
    [deviceUsersData]
  );

  const renderDeviceRoleLabel = (privilege: number) => {
    if (privilege === 14) return "Super Admin";
    if (privilege > 0) return `Admin (${privilege})`;
    return "User";
  };

  const renderNameSyncBadge = (u: BiometricDeviceUserRow) => {
    const st = u.deviceSyncStatus || "synced";
    if (st === "pending") {
      return <Badge variant="warning">Sync Pending</Badge>;
    }
    if (st === "failed") {
      return (
        <Badge variant="destructive" title={u.deviceSyncError || "Device sync failed"}>
          Sync Failed
        </Badge>
      );
    }
    return <Badge variant="success">Synced</Badge>;
  };

  useEffect(() => {
    void refreshAgentStatus();
    const id = setInterval(() => {
      void refreshAgentStatus();
    }, 30000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSyncDevice = async (device: BiometricDevice) => {
    setSyncingIds((prev) => [...prev, device.id]);
    try {
      const reqRes = await biometricService.requestAgentSync();
      if (!reqRes.ok) {
        const errMsg =
          reqRes.error ||
          "Local eSSL Agent Offline — Start the agent on the factory laptop.";
        showToast(errMsg, "warning");
        setApiStatus({ state: "connected" });
        setLiveStatus((prev) => ({
          ...prev,
          connected: false,
          error: errMsg,
        }));
        return;
      }

      const requestedAt = reqRes.requestedAt || new Date().toISOString();
      showToast(
        reqRes.message || "Sync requested from local eSSL agent...",
        "info"
      );

      // Poll agent status for up to 30 seconds until the local agent reports syncResult
      let completedResult: {
        ok: boolean;
        newPunches: number;
        alreadyProcessed: number;
        deviceReadOk: boolean;
        uploadOk: boolean;
        message: string;
        error?: string | null;
        completedAt: string;
      } | null = null;
      let latestTel:
        | Awaited<ReturnType<typeof biometricService.getSyncAgentStatus>>["agentTelemetry"]
        | undefined;

      for (let i = 0; i < 15; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const statusRes = await biometricService.getSyncAgentStatus().catch(() => null);
        const tel = statusRes?.agentTelemetry;
        if (!tel) continue;
        latestTel = tel;
        if (
          tel.lastManualSyncResult &&
          Date.parse(tel.lastManualSyncResult.completedAt) >= Date.parse(requestedAt)
        ) {
          completedResult = tel.lastManualSyncResult;
          break;
        }
      }

      if (completedResult) {
        await hrmsHydrationService.hydrateFromBackend().catch(() => undefined);
        showToast(completedResult.message, completedResult.ok ? "success" : "warning");
        setApiStatus({ state: "connected" });
        setLiveStatus((prev) => ({
          ...prev,
          connected: Boolean(latestTel?.deviceReachable ?? completedResult.deviceReadOk),
          userCounts: latestTel?.userCounts ?? prev?.userCounts,
          logCounts: latestTel?.logCounts ?? prev?.logCounts,
          serialNumber: latestTel?.serialNumber || prev?.serialNumber,
          deviceTime: latestTel?.deviceTime || prev?.deviceTime,
          lastSyncAt: latestTel?.lastSyncAt || prev?.lastSyncAt,
          pendingQueueCount: latestTel?.pendingQueueCount ?? prev?.pendingQueueCount,
          error: completedResult.ok ? undefined : completedResult.error || completedResult.message,
        }));
      } else {
        await refreshAgentStatus();
        showToast(
          reqRes.deviceReachable
            ? "Sync queued — agent will complete it on its next cycle."
            : "Agent Online — Biometric Device Unreachable.",
          reqRes.deviceReachable ? "info" : "warning"
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Failed to reach backend for eSSL sync";
      setApiStatus({ state: "error", message: msg });
      showToast(msg, "error");
    } finally {
      setSyncingIds((prev) => prev.filter((id) => id !== device.id));
      setRefreshTick((v) => v + 1);
    }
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

      <Dialog
        open={Boolean(editingNameUser)}
        onOpenChange={(open) => {
          if (!open) setEditingNameUser(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Edit Biometric User Name (PIN #{editingNameUser?.biometricPin})
            </DialogTitle>
            <DialogDescription>
              Updates the website display name and queues a name-only sync to the
              eSSL X2008 machine (max 23 ASCII characters on device). Existing PIN,
              fingerprint, and face templates are preserved.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveUserName(e)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="biometric-user-name-input">Employee Name</Label>
              <Input
                id="biometric-user-name-input"
                value={editNameValue}
                onChange={(e) => setEditNameValue(e.target.value)}
                maxLength={120}
                placeholder="Enter employee name"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingNameUser(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingName}>
                {savingName ? "Saving..." : "Save & Queue Sync"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 font-medium">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          apiStatus.state === "connected"
                            ? "bg-emerald-500"
                            : apiStatus.state === "error"
                            ? "bg-destructive"
                            : "bg-amber-500"
                        }`}
                      />
                      <span>
                        Backend API:{" "}
                        {apiStatus.state === "connected"
                          ? "Connected"
                          : apiStatus.state === "error"
                          ? `Error — ${apiStatus.message}`
                          : "Checking..."}
                      </span>
                    </div>
                    <span className="text-muted-foreground">
                      Stored Users: {deviceUsersData.summary.total} ({deviceUsersData.summary.mapped} Mapped / {deviceUsersData.summary.unmapped} Unmapped)
                    </span>
                  </div>

                  {liveStatus && (
                    <div className="space-y-2">
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                          liveStatus.reconciliationStatus === "Healthy"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        }`}
                      >
                        <div className="flex items-center gap-2 font-medium">
                          {liveStatus.connected ? (
                            <Wifi className="h-4 w-4 shrink-0" />
                          ) : (
                            <WifiOff className="h-4 w-4 shrink-0" />
                          )}
                          <span>
                            {liveStatus.connected
                              ? `${liveStatus.reconciliationStatus || "Live eSSL Connected"}${liveStatus.serialNumber ? ` • SN: ${liveStatus.serialNumber}` : ""}${liveStatus.userCounts != null ? ` • ${liveStatus.userCounts} Users` : ""}${liveStatus.logCounts != null ? ` • ${liveStatus.logCounts.toLocaleString("en-IN")} Device Logs` : ""}${liveStatus.totalStoredPunches != null ? ` • ${liveStatus.totalStoredPunches.toLocaleString("en-IN")} DB Punches` : ""}${liveStatus.deviceTime ? ` • Device Clock: ${liveStatus.deviceTime} IST` : ""}${liveStatus.clockDriftSeconds != null ? ` (Drift: ${liveStatus.clockDriftSeconds}s)` : ""}${liveStatus.duplicateCount ? ` • Duplicates: ${liveStatus.duplicateCount}` : ""}${liveStatus.pendingQueueCount ? ` • Pending: ${liveStatus.pendingQueueCount}` : ""}${liveStatus.lastSyncAt ? ` • Last Sync: ${formatDateTimeDDMMYYYY(liveStatus.lastSyncAt)}` : ""}`
                              : `${liveStatus.reconciliationStatus || "Not Connected"}: ${liveStatus.error || "Unreachable"}${liveStatus.pendingQueueCount ? ` • Queued: ${liveStatus.pendingQueueCount}` : ""}`}
                          </span>
                        </div>
                        {liveStatus.ntpStatus && (
                          <span className="text-[11px] opacity-85">
                            {liveStatus.ntpStatus}
                          </span>
                        )}
                      </div>
                      {(liveStatus.latestDevicePunchAt || liveStatus.latestDbPunchAt) && (
                        <div className="flex flex-wrap gap-4 px-1 text-[11px] text-muted-foreground">
                          <span>Latest Device Punch: <strong className="text-foreground">{liveStatus.latestDevicePunchAt || "-"}</strong></span>
                          <span>Latest DB Punch: <strong className="text-foreground">{liveStatus.latestDbPunchAt || "-"}</strong></span>
                          {liveStatus.laptopTimeIst && (
                            <span>Laptop IST: <strong className="text-foreground">{liveStatus.laptopTimeIst}</strong></span>
                          )}
                          <span>Duplicates: <strong className="text-foreground">{liveStatus.duplicateCount ?? 0}</strong></span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 min-[390px]:grid-cols-2 min-[480px]:grid-cols-3 gap-2 pt-1 sm:flex sm:flex-wrap">
                    <Button
                      variant="default"
                      size="sm"
                      className="min-h-[42px] px-3 text-xs min-[390px]:text-sm"
                      disabled={isSyncing}
                      onClick={() => void handleSyncDevice(dev)}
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
                      disabled={testingConnection}
                      onClick={() => void handleTestLiveConnection(dev.ipAddress)}
                    >
                      <Wifi
                        className={`h-4 w-4 shrink-0 ${testingConnection ? "animate-pulse" : ""}`}
                      />
                      Test Connection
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

      {/* Enrolled Device Users (Mapped vs Unmapped) */}
      <Card>
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <h3 className="text-base font-bold">
                Enrolled Device Users ({deviceUsersData.summary.total})
              </h3>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="success">
                Mapped: {deviceUsersData.summary.mapped}
              </Badge>
              <Badge variant="warning">
                Unmapped: {deviceUsersData.summary.unmapped}
              </Badge>
              <Badge variant="secondary">
                Admins: {adminDeviceUsers.length}
              </Badge>
              {deviceUsersData.summary.inactive > 0 && (
                <Badge variant="secondary">
                  Inactive: {deviceUsersData.summary.inactive}
                </Badge>
              )}
            </div>
          </div>

          <Tabs defaultValue="mapped">
            <TabsList>
              <TabsTrigger value="mapped">
                Mapped Users ({deviceUsersData.mapped.length})
              </TabsTrigger>
              <TabsTrigger value="unmapped">
                Unmapped Users ({deviceUsersData.unmapped.length})
              </TabsTrigger>
              <TabsTrigger value="admins">
                Admins / Super Admins ({adminDeviceUsers.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="mapped" className="mt-3">
              {deviceUsersError && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <span>Failed to load stored biometric users: {deviceUsersError}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void refreshAgentStatus()}
                  >
                    Retry
                  </Button>
                </div>
              )}
              {loadingUsers && deviceUsersData.summary.total === 0 ? (
                <p className="text-sm text-muted-foreground">Loading stored biometric users...</p>
              ) : deviceUsersData.mapped.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">
                  No mapped device users synced yet.
                </p>
              ) : (
                <div className="overflow-x-auto max-h-80">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>PIN</TableHead>
                        <TableHead>UID</TableHead>
                        <TableHead>Display / Device Name</TableHead>
                        <TableHead>HRMS Employee</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Auth</TableHead>
                        <TableHead>Device Sync</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {deviceUsersData.mapped.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell className="font-semibold text-primary">
                            {u.biometricPin}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {u.deviceUid}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {u.adminDisplayName || u.deviceName || (
                                <span className="italic text-muted-foreground">
                                  Device User #{u.biometricPin}
                                </span>
                              )}
                            </div>
                            {u.adminDisplayName && u.deviceName && u.adminDisplayName !== u.deviceName && (
                              <div className="text-[11px] text-muted-foreground">
                                Device: {u.deviceName}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            {u.matchedEmployeeId} — {u.employeeName || ""}
                          </TableCell>
                          <TableCell>
                            {renderDeviceRoleLabel(u.privilege)}
                          </TableCell>
                          <TableCell className="text-xs">
                            {u.hasPassword ? "Password " : ""}
                            {u.cardNumber ? `Card:${u.cardNumber}` : ""}
                            {!u.hasPassword && !u.cardNumber ? "Biometric" : ""}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1">
                              <Badge
                                variant={
                                  u.deviceStatus === "Active" ? "success" : "secondary"
                                }
                              >
                                {u.deviceStatus}
                              </Badge>
                              {renderNameSyncBadge(u)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => openEditNameModal(u)}
                            >
                              <Pencil className="h-3 w-3 mr-1" />
                              Edit Name
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="unmapped" className="mt-3">
              {deviceUsersData.unmapped.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">
                  No unmapped device users.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      Create HRMS profiles (salary/phone/department left pending admin setup) and link biometric PINs.
                    </p>
                    <Button
                      size="sm"
                      disabled={registeringAll}
                      onClick={() => void handleRegisterAllUnmapped()}
                    >
                      {registeringAll
                        ? "Registering..."
                        : `Register & Link All (${deviceUsersData.unmapped.length})`}
                    </Button>
                  </div>
                  <div className="overflow-x-auto max-h-80">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>PIN</TableHead>
                        <TableHead>UID</TableHead>
                        <TableHead>Display / Device Name</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Edit Name</TableHead>
                        <TableHead>Link to Employee</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {deviceUsersData.unmapped.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell className="font-semibold text-amber-600">
                            {u.biometricPin}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {u.deviceUid}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {u.adminDisplayName || u.deviceName || (
                                <span className="italic text-muted-foreground">
                                  Device User #{u.biometricPin}
                                </span>
                              )}
                            </div>
                            {u.adminDisplayName && u.deviceName && u.adminDisplayName !== u.deviceName && (
                              <div className="text-[11px] text-muted-foreground">
                                Device: {u.deviceName}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            {renderDeviceRoleLabel(u.privilege)}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1">
                              <Badge variant="warning">New / Unmapped</Badge>
                              {renderNameSyncBadge(u)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => openEditNameModal(u)}
                            >
                              <Pencil className="h-3 w-3 mr-1" />
                              Edit Name
                            </Button>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Select
                                value={mappingSelections[u.id] || ""}
                                onChange={(e) =>
                                  setMappingSelections((prev) => ({
                                    ...prev,
                                    [u.id]: e.target.value,
                                  }))
                                }
                                className="h-8 w-44 text-xs"
                              >
                                <option value="">Select Employee...</option>
                                {allEmployees.map((emp) => (
                                  <option key={emp.id} value={emp.id}>
                                    {emp.id} — {emp.fullName}
                                  </option>
                                ))}
                              </Select>
                              <Button
                                size="sm"
                                className="h-8 text-xs"
                                disabled={!mappingSelections[u.id] || mappingBusyId === u.id}
                                onClick={() => void handleLinkDeviceUser(u.id)}
                              >
                                Link
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                className="h-8 text-xs whitespace-nowrap"
                                disabled={mappingBusyId === u.id}
                                onClick={() => void handleRegisterDeviceUser(u)}
                              >
                                Register & Link
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  </div>
                </div>
              )}
            </TabsContent>

            <TabsContent value="admins" className="mt-3">
              {adminDeviceUsers.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4">
                  No device administrators or Super Admins synced yet.
                </p>
              ) : (
                <div className="overflow-x-auto max-h-80">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>PIN</TableHead>
                        <TableHead>UID</TableHead>
                        <TableHead>Display / Device Name</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Mapping</TableHead>
                        <TableHead>Device Sync</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {adminDeviceUsers.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell className="font-semibold text-primary">
                            {u.biometricPin}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {u.deviceUid}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {u.adminDisplayName || u.deviceName || (
                                <span className="italic text-muted-foreground">
                                  Device User #{u.biometricPin}
                                </span>
                              )}
                            </div>
                            {u.adminDisplayName && u.deviceName && u.adminDisplayName !== u.deviceName && (
                              <div className="text-[11px] text-muted-foreground">
                                Device: {u.deviceName}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="default">
                              {renderDeviceRoleLabel(u.privilege)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {u.mappingStatus === "Mapped" ? (
                              <span className="text-xs">
                                {u.matchedEmployeeId} — {u.employeeName || ""}
                              </span>
                            ) : (
                              <Badge variant="warning">Unmapped</Badge>
                            )}
                          </TableCell>
                          <TableCell>{renderNameSyncBadge(u)}</TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => openEditNameModal(u)}
                            >
                              <Pencil className="h-3 w-3 mr-1" />
                              Edit Name
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(editingNameUser)}
        onOpenChange={(open) => {
          if (!open) setEditingNameUser(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Edit Biometric User Name (PIN #{editingNameUser?.biometricPin})
            </DialogTitle>
            <DialogDescription>
              Updates the website display name and queues a name-only sync to the
              eSSL X2008 machine (max 23 ASCII characters on device). Existing PIN,
              fingerprint, and face templates are preserved.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveUserName(e)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="biometric-user-name-input">Employee Name</Label>
              <Input
                id="biometric-user-name-input"
                value={editNameValue}
                onChange={(e) => setEditNameValue(e.target.value)}
                maxLength={120}
                placeholder="Enter employee name"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingNameUser(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingName}>
                {savingName ? "Saving..." : "Save & Queue Sync"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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

          {deviceLogs.some((l) => l.punchType === "UNKNOWN") && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              {deviceLogs.filter((l) => l.punchType === "UNKNOWN").length} UNKNOWN punch(es) detected — preserved in logs and excluded from attendance/wage calculations.
            </div>
          )}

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
                          log.punchType === "IN"
                            ? "success"
                            : log.punchType === "OUT"
                              ? "secondary"
                              : "warning"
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
                      variant={
                        log.punchType === "IN"
                          ? "success"
                          : log.punchType === "OUT"
                            ? "secondary"
                            : "warning"
                      }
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

