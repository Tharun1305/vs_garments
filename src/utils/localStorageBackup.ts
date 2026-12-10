import { STORAGE_KEYS } from "@/services/storageService";

export const AUXILIARY_STORAGE_KEYS = [
  "vsg_hrms_attendance_seeded_date",
  "vsg_hrms_shift_wage_v1",
  "vsg_hrms_punch_logs_inout_v1",
  "vsg_hrms_active65_migrated_v1",
  "vsg_hrms_ai_cache_v1",
  "vsg_hrms_backend_user",
] as const;

const REDACTED_KEYS = new Set<string>(["vsg_hrms_backend_jwt"]);

export interface LocalStorageBackupPayload {
  meta: {
    app: "VS GARMENTS HRMS";
    exportedAt: string;
    schemaVersion: "phase1-backup-v1";
    totalKeysScanned: number;
    totalKeysPresent: number;
  };
  keys: Record<string, unknown>;
  recordCounts: Record<string, number>;
}

/**
 * Read-only utility that safely exports all `vsg_hrms_*` keys from browser
 * localStorage into a structured, timestamped JSON payload.
 * Redacts sensitive auth tokens and never mutates or deletes any localStorage data.
 */
export function createLocalStorageBackup(): LocalStorageBackupPayload {
  const keys: Record<string, unknown> = {};
  const recordCounts: Record<string, number> = {};

  if (typeof localStorage === "undefined") {
    return {
      meta: {
        app: "VS GARMENTS HRMS",
        exportedAt: new Date().toISOString(),
        schemaVersion: "phase1-backup-v1",
        totalKeysScanned: 0,
        totalKeysPresent: 0,
      },
      keys,
      recordCounts,
    };
  }

  const candidateKeys = new Set<string>([
    ...Object.values(STORAGE_KEYS),
    ...AUXILIARY_STORAGE_KEYS,
    ...REDACTED_KEYS,
  ]);

  for (let i = 0; i < localStorage.length; i += 1) {
    const k = localStorage.key(i);
    if (k && k.startsWith("vsg_hrms_")) {
      candidateKeys.add(k);
    }
  }

  let presentCount = 0;
  for (const key of Array.from(candidateKeys).sort()) {
    const raw = localStorage.getItem(key);
    if (raw === null) continue;
    presentCount += 1;

    if (REDACTED_KEYS.has(key)) {
      keys[key] = "[REDACTED]";
      recordCounts[key] = 1;
      continue;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      keys[key] = parsed;
      if (Array.isArray(parsed)) {
        recordCounts[key] = parsed.length;
      } else {
        recordCounts[key] = 1;
      }
    } catch {
      keys[key] = raw;
      recordCounts[key] = 1;
    }
  }

  return {
    meta: {
      app: "VS GARMENTS HRMS",
      exportedAt: new Date().toISOString(),
      schemaVersion: "phase1-backup-v1",
      totalKeysScanned: candidateKeys.size,
      totalKeysPresent: presentCount,
    },
    keys,
    recordCounts,
  };
}

/**
 * Triggers a browser download of the timestamped JSON backup without modifying
 * any existing localStorage state.
 */
export function downloadLocalStorageBackup(): LocalStorageBackupPayload {
  const payload = createLocalStorageBackup();
  const stamp = payload.meta.exportedAt.replace(/[:.]/g, "-");
  const filename = `vs-garments-localstorage-backup-${stamp}.json`;

  if (typeof document !== "undefined") {
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return payload;
}
