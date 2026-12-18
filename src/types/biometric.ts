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
  punchType: "IN" | "OUT" | "UNKNOWN";
  verifyMode: "Fingerprint" | "Face" | "Card" | "Password" | "Unknown";
}

export interface BiometricDeviceUserRow {
  id: number;
  deviceId: string;
  deviceUid: number;
  biometricPin: string;
  deviceName: string;
  adminDisplayName?: string | null;
  deviceSyncStatus?: "pending" | "synced" | "failed";
  deviceSyncError?: string | null;
  deviceSyncedAt?: string | null;
  nameUpdatedBy?: string | null;
  nameUpdatedAt?: string | null;
  privilege: number;
  hasPassword: boolean;
  cardNumber: string;
  fingerprintCount: number | null;
  faceEnrolled: boolean | null;
  matchedEmployeeId: string | null;
  mappingStatus: "Mapped" | "Unmapped";
  deviceStatus: "Active" | "Inactive";
  firstSeenAt: string;
  lastSeenAt: string;
  employeeName?: string | null;
  employeeDepartment?: string | null;
  employeeStatus?: string | null;
}
