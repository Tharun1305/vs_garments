import {
  biometricRepo,
  type StoredAttendanceRecord,
  type StoredWeeklyReport,
} from "../db/biometric.repo.js";
import {
  type DailyEmployeeWageRow,
  type RawPunchInput,
  calculateDailyWagesFromPunches,
  calculateShiftWage,
} from "./wageCalculator.js";

/**
 * Parses eSSL ADMS / USB .dat / CSV attendance export lines into normalized punches.
 * Supports formats:
 * - Tab-separated eSSL .dat: "VSG001\t2026-12-09 08:45:12\t0\t1"
 * - Comma-separated CSV: "VSG001,2026-12-09,08:45" or "VSG001,2026-12-09 08:45:12"
 */
export function parseEsslRawText(rawText: string): RawPunchInput[] {
  const punches: RawPunchInput[] = [];
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (/^(employee|emp|pin|id)[,\t]/i.test(line)) continue;
    const parts = line.includes("\t")
      ? line.split("\t").map((s) => s.trim())
      : line.split(",").map((s) => s.trim());

    if (parts.length < 2) continue;
    const employeeId = parts[0];
    if (!employeeId) continue;

    // Case 1: parts[1] = "YYYY-MM-DD HH:mm:ss"
    const dtMatch = parts[1].match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/);
    if (dtMatch) {
      punches.push({
        employeeId,
        workDate: dtMatch[1],
        time: dtMatch[2],
      });
      continue;
    }

    // Case 2: parts[1] = "YYYY-MM-DD", parts[2] = "HH:mm"
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(parts[1]) &&
      parts[2] &&
      /^\d{2}:\d{2}/.test(parts[2])
    ) {
      punches.push({
        employeeId,
        workDate: parts[1],
        time: parts[2].slice(0, 5),
      });
    }
  }

  return punches;
}

export type StoreBackendType = "postgresql" | "mongodb" | "local-file-fallback";

export async function processAndStoreEsslPunches(
  punches: RawPunchInput[],
  deviceId = "ESSL-VSG-01"
): Promise<{
  processed: DailyEmployeeWageRow[];
  backend: StoreBackendType;
}> {
  const calculated = calculateDailyWagesFromPunches(punches);
  const backend = await biometricRepo.savePunchesAndWages(
    punches,
    calculated,
    deviceId
  );
  return { processed: calculated, backend };
}

export async function syncStateToStore(
  attendanceRecords: StoredAttendanceRecord[],
  weeklyReports: StoredWeeklyReport[]
): Promise<{ backend: StoreBackendType }> {
  return biometricRepo.upsertState(attendanceRecords, weeklyReports);
}

export async function getWeeklyReportsFromStore(): Promise<{
  backend: StoreBackendType;
  reports: StoredWeeklyReport[];
}> {
  return biometricRepo.getWeeklyReports();
}

export async function verifyAndRecalculateAttendance(input: {
  employeeId: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status?: string;
  approvedWage?: number;
  notes?: string;
}): Promise<{
  backend: StoreBackendType;
  record: StoredAttendanceRecord;
}> {
  const status = input.status || "Present";
  const wage = calculateShiftWage(
    input.checkIn,
    input.checkOut,
    status,
    undefined,
    {
      employeeId: input.employeeId,
      verificationStatus: "Verified",
      approvedWage: input.approvedWage,
    }
  );
  const record: StoredAttendanceRecord = {
    employeeId: input.employeeId,
    date: input.date,
    checkIn: input.checkIn || "",
    checkOut: input.checkOut || "",
    status,
    source: "Manual",
    dailyWage: wage.dailyWage,
    shiftBreakdown: wage.shiftBreakdown,
    missingPunch: wage.missingPunch,
    pendingVerification: wage.pendingVerification,
    verificationStatus: "Verified",
    approvedWage: input.approvedWage,
    correctedByAdmin: true,
    notes: input.notes || "Verified by Admin",
    updatedAt: new Date().toISOString(),
  };

  const backend = await biometricRepo.saveVerifiedRecord(record);
  return { backend, record };
}

export async function getBiometricStoreStatus(): Promise<{
  backend: StoreBackendType;
  attendanceCount: number;
  weeklyReportsCount: number;
}> {
  return biometricRepo.getStatus();
}
