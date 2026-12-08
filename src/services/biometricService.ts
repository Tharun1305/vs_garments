import {
  INITIAL_BIOMETRIC_DEVICES,
  generateInitialPunchLogs,
} from "@/data/devices";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type { BiometricDevice, BiometricPunchLog } from "@/types";
import { getTodayISO } from "@/utils/dateFormatter";

export const biometricService = {
  getDevices(): BiometricDevice[] {
    return storageService.get<BiometricDevice[]>(
      STORAGE_KEYS.DEVICES,
      () => INITIAL_BIOMETRIC_DEVICES
    );
  },

  getLogs(deviceId?: string): BiometricPunchLog[] {
    const logs = storageService.get<BiometricPunchLog[]>(
      STORAGE_KEYS.PUNCH_LOGS,
      () => generateInitialPunchLogs(employeeService.getAll())
    );
    if (!deviceId) return logs;
    return logs.filter((l) => l.deviceId === deviceId);
  },

  createDevice(
    payload: Omit<BiometricDevice, "id" | "lastSync" | "totalPunchRecords">
  ): BiometricDevice {
    const all = this.getDevices();
    const created: BiometricDevice = {
      ...payload,
      id: `DEV-${Date.now()}`,
      lastSync: new Date().toISOString(),
      totalPunchRecords: 0,
    };
    storageService.set(STORAGE_KEYS.DEVICES, [created, ...all]);
    return created;
  },

  updateDevice(
    id: string,
    updates: Partial<BiometricDevice>
  ): BiometricDevice {
    const all = this.getDevices();
    let updated: BiometricDevice | null = null;
    const next = all.map((d) => {
      if (d.id === id) {
        updated = { ...d, ...updates };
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
   * Simulates syncing attendance from an ESSL terminal.
   * Marks any unmarked active employees (or creates simulated punch logs)
   * with source = "Biometric".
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
    const newLogs: BiometricPunchLog[] = [];
    let syncedCount = 0;

    // 1. Mark any unmarked active employees as Biometric Present
    for (const emp of activeEmployees) {
      if (!markedSet.has(emp.id)) {
        attendanceService.upsertRecord({
          employeeId: emp.id,
          date: today,
          status: "Present",
          checkIn: "08:55",
          checkOut: "18:05",
          source: "Biometric",
          notes: `Synced from ${device.deviceId}`,
        });
        syncedCount += 1;
      }
    }

    // 2. Also add 5 realistic recent punch log records to simulate live pull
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

    storageService.set(STORAGE_KEYS.PUNCH_LOGS, [...newLogs, ...existingLogs].slice(0, 100));

    return {
      device: updatedDevice,
      syncedCount: syncedDisplayCount,
      newLogs,
    };
  },

  reset(): void {
    storageService.set(STORAGE_KEYS.DEVICES, INITIAL_BIOMETRIC_DEVICES);
    storageService.set(
      STORAGE_KEYS.PUNCH_LOGS,
      generateInitialPunchLogs(employeeService.getAll())
    );
  },
};

