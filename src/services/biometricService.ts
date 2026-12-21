import {
  DEFAULT_ROUTER_IP,
  INITIAL_BIOMETRIC_DEVICES,
} from "@/data/devices";
import { API_CONFIG, apiRequest, syncMutation } from "@/services/apiClient";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import { weeklySalaryService } from "@/services/weeklySalaryService";
import type {
  BiometricDevice,
  BiometricDeviceStatus,
  BiometricDeviceUserRow,
  BiometricPunchLog,
} from "@/types";
import { getTodayISO } from "@/utils/dateFormatter";
import { aggregateBiometricPunchesByEmployee } from "@/utils/salaryCalculator";

const IPV4_REGEX = /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

export function isValidIPv4(ip: string): boolean {
  return IPV4_REGEX.test(ip.trim());
}

/**
 * Checks if the ESSL device IP is on the same local router subnet (/24) as the router IP.
 */
export function doesIpMatchRouter(deviceIp: string, routerIp: string): boolean {
  const cleanDevice = deviceIp.trim();
  const cleanRouter = routerIp.trim();
  if (!isValidIPv4(cleanDevice) || !isValidIPv4(cleanRouter)) {
    return false;
  }
  const dParts = cleanDevice.split(".");
  const rParts = cleanRouter.split(".");
  return (
    dParts[0] === rParts[0] &&
    dParts[1] === rParts[1] &&
    dParts[2] === rParts[2]
  );
}

export function resolveConnectionStatus(
  deviceIp: string,
  routerIp: string
): BiometricDeviceStatus {
  return doesIpMatchRouter(deviceIp, routerIp) ? "Connected" : "Disconnected";
}

export const biometricService = {
  getRouterIp(): string {
    return storageService.get<string>(
      STORAGE_KEYS.ROUTER_IP,
      () => DEFAULT_ROUTER_IP
    );
  },

  setRouterIp(routerIp: string): string {
    const clean = routerIp.trim();
    if (!isValidIPv4(clean)) {
      throw new Error("INVALID_ROUTER_IP");
    }
    storageService.set(STORAGE_KEYS.ROUTER_IP, clean);
    const all = storageService.get<BiometricDevice[]>(
      STORAGE_KEYS.DEVICES,
      () => INITIAL_BIOMETRIC_DEVICES
    );
    const synced = all.map((d) => ({
      ...d,
      status: resolveConnectionStatus(d.ipAddress, clean),
    }));
    storageService.set(STORAGE_KEYS.DEVICES, synced);
    return clean;
  },

  async detectRouterFromBackend(): Promise<{
    detected: boolean;
    hostIp: string | null;
    suggestedRouterIp: string;
    interfaceName: string | null;
  }> {
    return apiRequest("/biometric/network-info");
  },

  async getSyncAgentStatus(): Promise<{
    agentTelemetry?: {
      lastSyncAt: string | null;
      lastAttemptAt: string | null;
      lastDeviceReadAt?: string | null;
      lastUploadAt?: string | null;
      latestDevicePunchAt?: string | null;
      latestDbPunchAt?: string | null;
      totalStoredPunches?: number;
      agentOnline?: boolean;
      deviceReachable?: boolean;
      syncRequested?: boolean;
      deviceConnected: boolean;
      pendingQueueCount: number;
      lastError: string | null;
      serialNumber: string | null;
      deviceTime: string | null;
      laptopTimeIst?: string | null;
      clockDriftSeconds?: number | null;
      clockDriftWarning?: boolean;
      duplicateCount?: number;
      unmappedCount?: number;
      reconciliationStatus?: string;
      ntpStatus?: string;
      userCounts: number | null;
      logCounts: number | null;
      lastManualSyncResult?: {
        ok: boolean;
        newPunches: number;
        alreadyProcessed: number;
        deviceReadOk: boolean;
        uploadOk: boolean;
        message: string;
        error?: string | null;
        completedAt: string;
      } | null;
    };
  }> {
    return apiRequest("/biometric/status");
  },

  async requestAgentSync(): Promise<{
    ok: boolean;
    state: "queued" | "agent_offline";
    agentOnline: boolean;
    deviceReachable: boolean;
    requestedAt?: string;
    message?: string;
    error?: string;
  }> {
    return apiRequest("/biometric/request-sync", {
      method: "POST",
    });
  },

  async getDeviceUsers(): Promise<{
    mapped: BiometricDeviceUserRow[];
    unmapped: BiometricDeviceUserRow[];
    summary: { total: number; mapped: number; unmapped: number; inactive: number };
  }> {
    return apiRequest("/biometric/device-users");
  },

  async mapDeviceUser(
    deviceUserId: number,
    employeeId: string
  ): Promise<{ ok: boolean; relinkedPunches: number }> {
    return apiRequest(`/biometric/device-users/${deviceUserId}/map`, {
      method: "POST",
      body: JSON.stringify({ employeeId }),
    });
  },

  async registerDeviceUser(deviceUserId: number): Promise<{
    ok: boolean;
    matchedEmployeeId: string;
    relinkedPunches: number;
    recalculatedDays: number;
  }> {
    return apiRequest(`/biometric/device-users/${deviceUserId}/register`, {
      method: "POST",
    });
  },

  async registerAllUnmappedDeviceUsers(): Promise<{
    ok: boolean;
    registeredCount: number;
  }> {
    return apiRequest("/biometric/device-users/register-all", {
      method: "POST",
    });
  },

  async updateDeviceUserName(
    deviceUserId: number,
    adminDisplayName: string
  ): Promise<{
    ok: boolean;
    user: {
      id: number;
      biometricPin: string;
      adminDisplayName: string;
      deviceSyncStatus: "pending" | "synced" | "failed";
    };
  }> {
    return apiRequest(`/biometric/device-users/${deviceUserId}/name`, {
      method: "PATCH",
      body: JSON.stringify({ adminDisplayName }),
    });
  },

  async testLiveDeviceConnection(ip: string): Promise<{
    ok: boolean;
    connected: boolean;
    host?: string;
    port?: number;
    latencyMs?: number;
    userCounts?: number;
    logCounts?: number;
    logCapacity?: number;
    serialNumber?: string;
    deviceTime?: string;
    error?: string;
    hint?: string;
  }> {
    return apiRequest("/biometric/test-device", {
      method: "POST",
      body: JSON.stringify({ ip, port: 4370, commKey: 0 }),
    });
  },

  async pullLiveDeviceLogs(
    ip: string,
    deviceId: string
  ): Promise<{
    ok: boolean;
    error?: string;
    hint?: string;
    summary?: {
      usersFetched: number;
      rawLogsFetched: number;
      mappedEmployees: number;
      mappedPunches: number;
      punchLogsInserted: number;
      dailyAttendanceCalculated: number;
      attendanceRowsInserted: number;
      attendanceRowsUpdated: number;
      unmappedDeviceUserIds: string[];
      deviceInfo?: {
        serialNumber?: string;
        deviceTime?: string;
      };
      dateRange: { earliest: string | null; latest: string | null };
    };
  }> {
    const data = await apiRequest<{
      ok: boolean;
      error?: string;
      hint?: string;
      summary?: {
        usersFetched: number;
        rawLogsFetched: number;
        mappedEmployees: number;
        mappedPunches: number;
        punchLogsInserted: number;
        dailyAttendanceCalculated: number;
        attendanceRowsInserted: number;
        attendanceRowsUpdated: number;
        unmappedDeviceUserIds: string[];
        deviceInfo?: {
          serialNumber?: string;
          deviceTime?: string;
        };
        dateRange: { earliest: string | null; latest: string | null };
      };
    }>("/biometric/pull-device", {
      method: "POST",
      body: JSON.stringify({ ip, port: 4370, commKey: 0, deviceId, saveToDb: true }),
    });

    if (data.ok && data.summary) {
      const current = storageService.get<BiometricDevice[]>(
        STORAGE_KEYS.DEVICES,
        () => INITIAL_BIOMETRIC_DEVICES
      );
      const nowIso = new Date().toISOString();
      const updated = current.map((d) =>
        d.deviceId === deviceId || d.ipAddress === ip
          ? {
              ...d,
              status: "Connected" as BiometricDeviceStatus,
              lastSync: nowIso,
              totalPunchRecords: data.summary!.rawLogsFetched,
            }
          : d
      );
      storageService.set(STORAGE_KEYS.DEVICES, updated);
    }

    return data;
  },

  getDevices(): BiometricDevice[] {
    const routerIp = this.getRouterIp();
    const devices = storageService.get<BiometricDevice[]>(
      STORAGE_KEYS.DEVICES,
      () => INITIAL_BIOMETRIC_DEVICES
    );
    const primaryOnly =
      devices.length > 0
        ? devices.slice(0, 1)
        : INITIAL_BIOMETRIC_DEVICES.slice(0, 1);
    return primaryOnly.map((d) => ({
      ...d,
      status: resolveConnectionStatus(d.ipAddress, routerIp),
    }));
  },

  getLogs(deviceId?: string): BiometricPunchLog[] {
    const logs = storageService.get<BiometricPunchLog[]>(
      STORAGE_KEYS.PUNCH_LOGS,
      () => []
    );

    if (!deviceId) return logs;
    return logs.filter((l) => l.deviceId === deviceId);
  },

  createDevice(
    payload: Omit<BiometricDevice, "id" | "lastSync" | "totalPunchRecords">
  ): BiometricDevice {
    const routerIp = this.getRouterIp();
    const created: BiometricDevice = {
      ...payload,
      status: resolveConnectionStatus(payload.ipAddress, routerIp),
      id: `DEV-${Date.now()}`,
      lastSync: new Date().toISOString(),
      totalPunchRecords: 0,
    };
    storageService.set(STORAGE_KEYS.DEVICES, [created]);
    syncMutation("/devices", {
      method: "POST",
      body: JSON.stringify(created),
    });
    return created;
  },

  updateDevice(
    id: string,
    updates: Partial<BiometricDevice>
  ): BiometricDevice {
    const routerIp = this.getRouterIp();
    const all = this.getDevices();
    let updated: BiometricDevice | null = null;
    const next = all.map((d) => {
      if (d.id === id) {
        const merged = { ...d, ...updates };
        updated = {
          ...merged,
          status: resolveConnectionStatus(merged.ipAddress, routerIp),
        };
        return updated;
      }
      return d;
    });
    if (!updated) throw new Error("DEVICE_NOT_FOUND");
    storageService.set(STORAGE_KEYS.DEVICES, next);
    syncMutation("/devices", {
      method: "POST",
      body: JSON.stringify(updated),
    });
    return updated;
  },

  removeDevice(id: string): void {
    const all = this.getDevices();
    storageService.set(
      STORAGE_KEYS.DEVICES,
      all.filter((d) => d.id !== id)
    );
    syncMutation(`/devices/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  /**
   * Simulates syncing attendance from the ESSL terminal.
   * Marks any unmarked active employees with source = "Biometric".
   */
  simulateSync(id: string): {
    device: BiometricDevice;
    syncedCount: number;
    newLogs: BiometricPunchLog[];
  } {
    const devices = this.getDevices();
    const device = devices.find((d) => d.id === id);
    if (!device) throw new Error("DEVICE_NOT_FOUND");
    if (device.status === "Disconnected" || device.status === "Error") {
      throw new Error("DEVICE_DISCONNECTED");
    }

    const today = getTodayISO();
    const activeEmployees = employeeService
      .getAll()
      .filter((e) => e.status === "Active");
    const todayAttendance = attendanceService.getByDate(today);
    const markedSet = new Set(todayAttendance.map((r) => r.employeeId));

    const existingLogs = this.getLogs();
    const pairedPunches = aggregateBiometricPunchesByEmployee(
      existingLogs,
      today
    );
    const newLogs: BiometricPunchLog[] = [];
    let syncedCount = 0;

    // 1. Sync unmarked active employees from biometric punch pairs (never duplicates existing date records)
    for (const emp of activeEmployees) {
      if (!markedSet.has(emp.id)) {
        const punched = pairedPunches.get(emp.id);
        attendanceService.upsertRecord({
          employeeId: emp.id,
          date: today,
          status: "Present",
          checkIn: punched?.checkIn || "08:50",
          checkOut: punched ? punched.checkOut : "18:05",
          source: "Biometric",
          notes: `Synced from ${device.deviceId}`,
          correctedByAdmin: false,
        });
        syncedCount += 1;
      }
    }

    // 2. Append live verification pull for a few recently scanned employees (without duplicating date logs in UI)
    const sampleSubset = activeEmployees.slice(0, 5);
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");

    sampleSubset.forEach((emp, index) => {
      const log: BiometricPunchLog = {
        id: `LOG-${Date.now()}-${index}`,
        deviceId: device.deviceId,
        deviceName: device.name,
        biometricId: emp.biometricId,
        employeeId: emp.id,
        employeeName: emp.fullName,
        punchTime: `${today} ${hh}:${mm}:${String(10 + index * 7).padStart(2, "0")}`,
        punchType: now.getHours() >= 16 ? "OUT" : "IN",
        verifyMode: index % 2 === 0 ? "Fingerprint" : "Face",
      };
      newLogs.push(log);
    });

    const syncedDisplayCount = syncedCount > 0 ? syncedCount : newLogs.length;

    const updatedDevice = this.updateDevice(id, {
      status: "Connected",
      lastSync: new Date().toISOString(),
      totalPunchRecords: device.totalPunchRecords + syncedDisplayCount,
    });

    const maxLogs = Math.max(300, activeEmployees.length * 5);
    storageService.set(
      STORAGE_KEYS.PUNCH_LOGS,
      [...newLogs, ...existingLogs].slice(0, maxLogs)
    );

    const { allWeeks } = weeklySalaryService.syncAndGetAll();
    void weeklySalaryService.persistToBackend(
      attendanceService.getAll(),
      allWeeks
    );

    return {
      device: updatedDevice,
      syncedCount: syncedDisplayCount,
      newLogs,
    };
  },

  getAutoSyncEnabled(): boolean {
    return storageService.get<boolean>(STORAGE_KEYS.BIOMETRIC_AUTO_SYNC, () => false);
  },

  setAutoSyncEnabled(enabled: boolean): boolean {
    storageService.set(STORAGE_KEYS.BIOMETRIC_AUTO_SYNC, enabled);
    return enabled;
  },

  /**
   * Imports raw eSSL ADMS / USB .dat / CSV logs, pairs first & last punch per day,
   * calculates strict ₹420 / ₹550 / Pending Verification wages, and syncs to backend.
   */
  async importEsslLogText(
    rawText: string,
    deviceId = "ESSL-VSG-01"
  ): Promise<{
    importedPunches: number;
    processedDays: number;
  }> {
    const employees = employeeService.getAll();
    const byIdOrBio = new Map<string, typeof employees[number]>();
    for (const emp of employees) {
      byIdOrBio.set(emp.id.toUpperCase(), emp);
      byIdOrBio.set(emp.biometricId.toUpperCase(), emp);
    }

    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsedLogs: BiometricPunchLog[] = [];
    const datesAffected = new Set<string>();
    const device = this.getDevices()[0] ?? INITIAL_BIOMETRIC_DEVICES[0];

    for (const line of lines) {
      if (/^(employee|emp|pin|id)[,\t]/i.test(line)) continue;
      const parts = line.includes("\t")
        ? line.split("\t").map((s) => s.trim())
        : line.split(",").map((s) => s.trim());
      if (parts.length < 2) continue;

      const emp = byIdOrBio.get(parts[0].toUpperCase());
      if (!emp) continue;

      let dateStr = "";
      let timeStr = "";
      const dtMatch = parts[1].match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)/);
      if (dtMatch) {
        dateStr = dtMatch[1];
        timeStr = dtMatch[2].length === 5 ? `${dtMatch[2]}:00` : dtMatch[2];
      } else if (
        /^\d{4}-\d{2}-\d{2}$/.test(parts[1]) &&
        parts[2] &&
        /^\d{2}:\d{2}/.test(parts[2])
      ) {
        dateStr = parts[1];
        timeStr = parts[2].length === 5 ? `${parts[2]}:00` : parts[2].slice(0, 8);
      }
      if (!dateStr || !timeStr) continue;

      let explicitType: BiometricPunchLog["punchType"] | null = null;
      if (dtMatch && parts[2]) {
        const rawT = parts[2].toUpperCase();
        if (rawT === "IN" || rawT === "0" || rawT === "3" || rawT === "4") {
          explicitType = "IN";
        } else if (rawT === "OUT" || rawT === "1" || rawT === "2" || rawT === "5") {
          explicitType = "OUT";
        } else {
          explicitType = "UNKNOWN";
        }
      }

      datesAffected.add(dateStr);
      parsedLogs.push({
        id: `LOG-${dateStr}-${emp.id}-${timeStr.replace(/:/g, "")}`,
        deviceId,
        deviceName: device.name,
        biometricId: emp.biometricId,
        employeeId: emp.id,
        employeeName: emp.fullName,
        punchTime: `${dateStr} ${timeStr}`,
        punchType:
          explicitType ?? (Number(timeStr.slice(0, 2)) >= 16 ? "OUT" : "IN"),
        verifyMode: "Fingerprint",
      });
    }

    if (parsedLogs.length === 0) {
      throw new Error("NO_VALID_PUNCHES");
    }

    const existingLogs = this.getLogs();
    const mergedLogs = Array.from(
      new Map([...parsedLogs, ...existingLogs].map((l) => [l.id, l])).values()
    ).slice(0, Math.max(500, employees.length * 8));
    storageService.set(STORAGE_KEYS.PUNCH_LOGS, mergedLogs);

    let processedDays = 0;
    for (const dateISO of datesAffected) {
      const paired = aggregateBiometricPunchesByEmployee(mergedLogs, dateISO);
      for (const [empId, times] of paired.entries()) {
        if (!parsedLogs.some((l) => l.employeeId === empId && l.punchTime.startsWith(dateISO))) {
          continue;
        }
        attendanceService.upsertRecord({
          employeeId: empId,
          date: dateISO,
          status: "Present",
          checkIn: times.checkIn,
          checkOut: times.checkOut,
          source: "Biometric",
          notes: `Imported from eSSL (${deviceId})`,
          correctedByAdmin: false,
        });
        processedDays += 1;
      }
    }

    const { allWeeks } = weeklySalaryService.syncAndGetAll();
    void weeklySalaryService.persistToBackend(
      attendanceService.getAll(),
      allWeeks
    );

    // Also forward raw log to backend MongoDB endpoint (best effort)
    try {
      const normalizedLines = parsedLogs
        .map((l) => `${l.employeeId},${l.punchTime}`)
        .join("\n");
      await fetch(`${API_CONFIG.esslGatewayUrl}/import-logs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: normalizedLines, deviceId }),
      });
    } catch {
      // ignore if backend offline
    }

    return {
      importedPunches: parsedLogs.length,
      processedDays,
    };
  },

  reset(): void {
    storageService.set(STORAGE_KEYS.ROUTER_IP, DEFAULT_ROUTER_IP);
    storageService.set(STORAGE_KEYS.DEVICES, INITIAL_BIOMETRIC_DEVICES);
    storageService.set(STORAGE_KEYS.PUNCH_LOGS, []);
  },
};

