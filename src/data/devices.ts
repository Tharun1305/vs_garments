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
  employees: Employee[]
): BiometricPunchLog[] {
  const today = getTodayISO();
  const sampleStaff = employees.slice(0, 12);
  const dev = INITIAL_BIOMETRIC_DEVICES[0];
  return sampleStaff.map((emp, idx) => {
    const min = String(47 + (idx % 12)).padStart(2, "0");
    return {
      id: `LOG-${today}-${emp.id}`,
      deviceId: dev.deviceId,
      deviceName: dev.name,
      biometricId: emp.biometricId,
      employeeId: emp.id,
      employeeName: emp.fullName,
      punchTime: `${today} 08:${min}:14`,
      punchType: "IN",
      verifyMode: idx % 3 === 0 ? "Face" : "Fingerprint",
    };
  });
}

