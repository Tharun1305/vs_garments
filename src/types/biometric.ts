export type BiometricDeviceStatus =
  | "Connected"
  | "Disconnected"
  | "Syncing"
  | "Error";

export interface BiometricDevice {
  id: string;
  deviceId: string;
  name: string;
  model: string;
  ipAddress: string;
  location: string;
  status: BiometricDeviceStatus;
  lastSync: string; // ISO string
  totalPunchRecords: number;
}

export interface BiometricPunchLog {
  id: string;
  deviceId: string;
  deviceName: string;
  biometricId: string;
  employeeId: string;
  employeeName: string;
  punchTime: string; // YYYY-MM-DD HH:mm:ss
  punchType: "IN" | "OUT";
  verifyMode: "Fingerprint" | "Face" | "Card";
}
