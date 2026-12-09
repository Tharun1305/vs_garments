import type { BiometricDevice, BiometricPunchLog, Employee } from "@/types";
import { getTodayISO } from "@/utils/dateFormatter";

export const DEFAULT_ROUTER_IP = "192.168.1.1";

export const INITIAL_BIOMETRIC_DEVICES: BiometricDevice[] = [
  {
    id: "DEV-1",
    deviceId: "ESSL-VSG-01",
    name: "Main Gate ESSL Terminal",
    model: "eSSL X990",
    ipAddress: "192.168.1.201",
    location: "Factory Main Gate",
    status: "Connected",
    lastSync: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    totalPunchRecords: 1420,
  },
];

export function generateInitialPunchLogs(
  employees: Employee[],
  device: Pick<BiometricDevice, "deviceId" | "name"> = INITIAL_BIOMETRIC_DEVICES[0]
): BiometricPunchLog[] {
  const today = getTodayISO();
  const activeStaff = employees.filter((e) => e.status === "Active");
  const staffToLog = activeStaff.length > 0 ? activeStaff : employees;

  return staffToLog.map((emp, idx) => {
    const totalSeconds = 8 * 3600 + 30 * 60 + idx * 25;
    const hh = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
    const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
    const ss = String(totalSeconds % 60).padStart(2, "0");

    return {
      id: `LOG-${today}-${emp.id}`,
      deviceId: device.deviceId,
      deviceName: device.name,
      biometricId: emp.biometricId,
      employeeId: emp.id,
      employeeName: emp.fullName,
      punchTime: `${today} ${hh}:${mm}:${ss}`,
      punchType: "IN",
      verifyMode: idx % 3 === 0 ? "Face" : "Fingerprint",
    };
  });
}

