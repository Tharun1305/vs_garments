import {
  DEFAULT_ROUTER_IP,
  INITIAL_BIOMETRIC_DEVICES,
  generateInitialPunchLogs,
} from "@/data/devices";
import { API_CONFIG } from "@/services/apiClient";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type {
  BiometricDevice,
  BiometricDeviceStatus,
  BiometricPunchLog,
} from "@/types";
import { getTodayISO } from "@/utils/dateFormatter";
import { aggregateBiometricPunchesByEmployee } from "@/utils/salaryCalculator";

const IPV4_REGEX = /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const PUNCH_PAIR_SEED_KEY = "vsg_hrms_punch_logs_inout_v1";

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
    const res = await fetch(`${API_CONFIG.esslGatewayUrl}/network-info`);
    if (!res.ok) {
      throw new Error("NETWORK_DETECT_FAILED");
    }
    return (await res.json()) as {
      detected: boolean;
      hostIp: string | null;
      suggestedRouterIp: string;
      interfaceName: string | null;
    };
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
    const allEmployees = employeeService.getAll();
    const activeEmployees = allEmployees.filter((e) => e.status === "Active");
    const staffPool = activeEmployees.length > 0 ? activeEmployees : allEmployees;
    const primaryDevice = this.getDevices()[0] ?? INITIAL_BIOMETRIC_DEVICES[0];

    let logs = storageService.get<BiometricPunchLog[]>(
      STORAGE_KEYS.PUNCH_LOGS,
      () => generateInitialPunchLogs(staffPool, primaryDevice)
    );

    const today = getTodayISO();

    try {
      if (
        typeof localStorage !== "undefined" &&
        !localStorage.getItem(PUNCH_PAIR_SEED_KEY)
      ) {
        const freshPaired = generateInitialPunchLogs(staffPool, primaryDevice);
        const oldNonToday = logs.filter((l) => !l.punchTime.startsWith(today));
        const customToday = logs.filter(
          (l) =>
            l.punchTime.startsWith(today) &&
            !l.id.startsWith(`LOG-${today}-${l.employeeId}`)
        );
        const maxInit = Math.max(350, staffPool.length * 5);
        const combined = [...customToday, ...freshPaired, ...oldNonToday];
        logs = Array.from(new Map(combined.map((l) => [l.id, l])).values()).slice(
          0,
          maxInit
        );
        storageService.set(STORAGE_KEYS.PUNCH_LOGS, logs);
        localStorage.setItem(PUNCH_PAIR_SEED_KEY, "1");
      }
    } catch {
      // ignore non-browser storage issues
    }

    const todayLogs = logs.filter((l) => l.punchTime.startsWith(today));
    const loggedTodayIds = new Set(todayLogs.map((l) => l.employeeId));
    const missingTodayLogs = generateInitialPunchLogs(
      staffPool,
      primaryDevice
    ).filter((log) => !loggedTodayIds.has(log.employeeId));

    if (missingTodayLogs.length > 0) {
      const olderLogs = logs.filter((l) => !l.punchTime.startsWith(today));
      const maxLogs = Math.max(350, staffPool.length * 5);
      logs = [...todayLogs, ...missingTodayLogs, ...olderLogs].slice(0, maxLogs);
      storageService.set(STORAGE_KEYS.PUNCH_LOGS, logs);
    }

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
    return updated;
  },

  removeDevice(id: string): void {
    const all = this.getDevices();
    storageService.set(
      STORAGE_KEYS.DEVICES,
      all.filter((d) => d.id !== id)
    );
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

    return {
      device: updatedDevice,
      syncedCount: syncedDisplayCount,
      newLogs,
    };
  },

  reset(): void {
    storageService.set(STORAGE_KEYS.ROUTER_IP, DEFAULT_ROUTER_IP);
    storageService.set(STORAGE_KEYS.DEVICES, INITIAL_BIOMETRIC_DEVICES);
    storageService.set(
      STORAGE_KEYS.PUNCH_LOGS,
      generateInitialPunchLogs(employeeService.getAll())
    );
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(PUNCH_PAIR_SEED_KEY, "1");
      }
    } catch {
      // ignore non-browser storage errors
    }
  },
};

