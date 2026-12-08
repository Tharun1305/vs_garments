import type { BiometricDevice, BiometricPunchLog, Employee } from "@/types";
import { getTodayISO } from "@/utils/dateFormatter";

export const INITIAL_BIOMETRIC_DEVICES: BiometricDevice[] = [
  {
    id: "DEV-1",
    deviceId: "ESSL-VSG-01",
    name: "Main Gate Entrance",
    model: "eSSL X990",
    ipAddress: "192.168.1.201",
    location: "Factory Main Gate",
    status: "Connected",
    lastSync: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    totalPunchRecords: 1420,
  },
  {
    id: "DEV-2",
    deviceId: "ESSL-VSG-02",
    name: "Stitching Floor A",
    model: "eSSL MB160",
    ipAddress: "192.168.1.202",
    location: "Ground Floor - Stitching Line 1-3",
    status: "Connected",
    lastSync: new Date(Date.now() - 32 * 60 * 1000).toISOString(),
    totalPunchRecords: 2150,
  },
  {
    id: "DEV-3",
    deviceId: "ESSL-VSG-03",
    name: "Cutting & Finishing Bay",
    model: "eSSL K30 Pro",
    ipAddress: "192.168.1.203",
    location: "First Floor - Cutting & Ironing",
    status: "Connected",
    lastSync: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    totalPunchRecords: 980,
  },
  {
    id: "DEV-4",
    deviceId: "ESSL-VSG-04",
    name: "Packing & Warehouse Gate",
    model: "eSSL F22",
    ipAddress: "192.168.1.204",
    location: "Dispatch & Packing Wing",
    status: "Disconnected",
    lastSync: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
    totalPunchRecords: 615,
  },
];

export function generateInitialPunchLogs(
  employees: Employee[]
): BiometricPunchLog[] {
  const today = getTodayISO();
  const sampleStaff = employees.slice(0, 12);
  return sampleStaff.map((emp, idx) => {
    const dev = INITIAL_BIOMETRIC_DEVICES[idx % 3];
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

