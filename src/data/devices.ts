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

  const logs: BiometricPunchLog[] = [];

  staffToLog.forEach((emp, idx) => {
    const mode: BiometricPunchLog["verifyMode"] =
      idx % 3 === 0 ? "Face" : "Fingerprint";
    const isEveningOnly = idx === 14 || idx === 38;
    const isBothShifts = idx === 1 || idx % 6 === 0;
    const isMissingOut = idx === 17 || idx === 33;

    // Morning or Evening IN punch
    let inTime = "08:45:00";
    if (isEveningOnly) {
      inTime = idx === 14 ? "17:25:12" : "17:30:05";
    } else if (isBothShifts) {
      inTime = idx === 1 ? "09:00:00" : "08:45:18";
    } else {
      const totalSeconds = 8 * 3600 + 30 * 60 + idx * 25;
      const hh = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
      const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
      const ss = String(totalSeconds % 60).padStart(2, "0");
      inTime = `${hh}:${mm}:${ss}`;
    }

    logs.push({
      id: `LOG-${today}-${emp.id}-IN`,
      deviceId: device.deviceId,
      deviceName: device.name,
      biometricId: emp.biometricId,
      employeeId: emp.id,
      employeeName: emp.fullName,
      punchTime: `${today} ${inTime}`,
      punchType: "IN",
      verifyMode: mode,
    });

    // Matching OUT punch (omitted intentionally for VSG018 & VSG034 to demonstrate missing punch alert)
    if (!isMissingOut) {
      let outTime = "18:05:10";
      if (isEveningOnly) {
        outTime = idx === 14 ? "20:45:10" : "21:00:15";
      } else if (isBothShifts) {
        outTime = "20:35:20";
      } else {
        const min = String(35 + (idx % 24)).padStart(2, "0");
        outTime = `17:${min}:14`;
      }

      logs.push({
        id: `LOG-${today}-${emp.id}-OUT`,
        deviceId: device.deviceId,
        deviceName: device.name,
        biometricId: emp.biometricId,
        employeeId: emp.id,
        employeeName: emp.fullName,
        punchTime: `${today} ${outTime}`,
        punchType: "OUT",
        verifyMode: mode,
      });
    }
  });

  return logs;
}

