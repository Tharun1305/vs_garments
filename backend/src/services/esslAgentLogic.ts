import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { EsslDeviceUser } from "./esslTcpClient.js";

export interface QueuedPunch {
  recordKey: string;
  userSn: number;
  deviceUserId: string;
  workDate: string; // YYYY-MM-DD
  time: string; // HH:mm
  second: number;
  punchType: "IN" | "OUT" | "UNKNOWN";
  verifyMode: string;
  inOutState?: number;
}

export interface AgentCheckpointState {
  lastSyncedTimestamp: string | null; // "YYYY-MM-DD HH:mm:ss"
  cutoffTimestamp: string | null; // Hard floor "YYYY-MM-DD HH:mm:ss" (never bypassed by overlap)
  cutoffIstAt: string | null; // Exact IST ISO timestamp when fresh attendance started
  recentSyncedKeys: string[]; // keys within rolling overlap window
  lastSyncAt: string | null;
  lastUsersHash: string | null;
  pendingQueue: QueuedPunch[];
}

export function formatIstTimestamp(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  const hr = get("hour");
  return `${get("year")}-${get("month")}-${get("day")} ${hr === "24" ? "00" : hr}:${get("minute")}:${get("second")}`;
}

export function computeClockDriftSeconds(
  deviceTimeStr: string | null | undefined,
  laptopIstStr: string | null | undefined
): number | null {
  if (!deviceTimeStr || !laptopIstStr) return null;
  const parseIst = (s: string): number | null => {
    const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return null;
    const sec = m[6] || "00";
    const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${sec}+05:30`);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  };
  const dMs = parseIst(deviceTimeStr);
  const lMs = parseIst(laptopIstStr);
  if (dMs === null || lMs === null) return null;
  return Math.round((dMs - lMs) / 1000);
}

export function computeUsersSnapshotHash(users: EsslDeviceUser[]): string {
  const normalized = [...users]
    .map((u) => ({
      uid: u.uid,
      role: u.role,
      userId: u.userId.trim(),
      name: u.name.trim(),
      hasPassword: Boolean(u.hasPassword),
      cardNumber: u.cardNumber || "",
    }))
    .sort((a, b) => a.userId.localeCompare(b.userId));
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex");
}

export function buildPunchTimestamp(p: {
  workDate: string;
  time: string;
  second?: number;
}): string {
  const sec = String(p.second ?? 0).padStart(2, "0");
  return `${p.workDate} ${p.time.slice(0, 5)}:${sec}`;
}

export function buildStableRecordKey(p: {
  deviceUserId: string;
  workDate: string;
  time: string;
  second?: number;
  userSn: number;
}): string {
  // Composite key preserves distinct punches even with identical timestamps
  // and remains immune to 16-bit userSn wrap-around when combined with rolling timestamp window.
  return `${p.deviceUserId.trim()}|${buildPunchTimestamp(p)}|${p.userSn}`;
}

export function shiftTimestampMinutes(ts: string, deltaMinutes: number): string {
  // Parse "YYYY-MM-DD HH:mm:ss" in UTC-neutral math (calendar arithmetic)
  const [datePart, timePart] = ts.split(" ");
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh, mm, ss] = timePart.split(":").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm, ss || 0));
  dt.setUTCMinutes(dt.getUTCMinutes() + deltaMinutes);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())} ${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}:${pad(dt.getUTCSeconds())}`;
}

/**
 * Selects punches that have not yet been durably synced or queued.
 * Uses a rolling 24-hour overlap window (1440 min) before lastSyncedTimestamp
 * plus stable recordKey deduplication, immune to 16-bit userSn wrap-around and >20 punch bursts.
 */
export function selectIncrementalPunches(
  deviceLogs: Array<{
    userSn: number;
    deviceUserId: string;
    workDate: string;
    time: string;
    second?: number;
    punchType?: "IN" | "OUT" | "UNKNOWN";
    verifyMode?: string;
    inOutState?: number;
  }>,
  state: AgentCheckpointState,
  overlapMinutes = 1440
): QueuedPunch[] {
  const recentSet = new Set(state.recentSyncedKeys);
  const queuedSet = new Set(state.pendingQueue.map((q) => q.recordKey));
  const overlapFloor = state.lastSyncedTimestamp
    ? shiftTimestampMinutes(state.lastSyncedTimestamp, -overlapMinutes)
    : null;
  // Hard cutoff floor: 24-hour overlap window must NEVER reach back before cutoffTimestamp
  const floorTs =
    state.cutoffTimestamp && overlapFloor
      ? state.cutoffTimestamp > overlapFloor
        ? state.cutoffTimestamp
        : overlapFloor
      : state.cutoffTimestamp || overlapFloor;

  const selected: QueuedPunch[] = [];
  for (const log of deviceLogs) {
    const ts = buildPunchTimestamp(log);
    if (floorTs && ts < floorTs) continue;

    const recordKey = buildStableRecordKey(log);
    if (recentSet.has(recordKey) || queuedSet.has(recordKey)) continue;

    queuedSet.add(recordKey);
    selected.push({
      recordKey,
      userSn: log.userSn,
      deviceUserId: log.deviceUserId.trim(),
      workDate: log.workDate,
      time: log.time,
      second: log.second ?? 0,
      punchType: log.punchType || "UNKNOWN",
      verifyMode: log.verifyMode || "Fingerprint",
      inOutState: log.inOutState,
    });
  }

  return selected;
}

/**
 * Advances checkpoint ONLY for a batch confirmed as committed to PostgreSQL.
 */
export function commitBatchToState(
  state: AgentCheckpointState,
  committedBatch: QueuedPunch[],
  maxRecentKeys = 5000
): AgentCheckpointState {
  const committedKeys = new Set(committedBatch.map((b) => b.recordKey));
  let maxTs = state.lastSyncedTimestamp;
  const mergedKeys = [...state.recentSyncedKeys];

  for (const b of committedBatch) {
    const ts = buildPunchTimestamp(b);
    if (!maxTs || ts > maxTs) maxTs = ts;
    mergedKeys.push(b.recordKey);
  }

  const dedupedKeys =
    mergedKeys.length > maxRecentKeys
      ? mergedKeys.slice(mergedKeys.length - maxRecentKeys)
      : mergedKeys;

  return {
    lastSyncedTimestamp: maxTs,
    cutoffTimestamp: state.cutoffTimestamp ?? null,
    cutoffIstAt: state.cutoffIstAt ?? null,
    recentSyncedKeys: dedupedKeys,
    lastSyncAt: new Date().toISOString(),
    lastUsersHash: state.lastUsersHash,
    pendingQueue: state.pendingQueue.filter((q) => !committedKeys.has(q.recordKey)),
  };
}

export function loadAgentState(stateFile: string): AgentCheckpointState {
  try {
    if (fs.existsSync(stateFile)) {
      const parsed = JSON.parse(
        fs.readFileSync(stateFile, "utf-8")
      ) as Partial<AgentCheckpointState>;
      return {
        lastSyncedTimestamp: parsed.lastSyncedTimestamp || null,
        cutoffTimestamp: parsed.cutoffTimestamp || null,
        cutoffIstAt: parsed.cutoffIstAt || null,
        recentSyncedKeys: Array.isArray(parsed.recentSyncedKeys)
          ? parsed.recentSyncedKeys
          : [],
        lastSyncAt: parsed.lastSyncAt || null,
        lastUsersHash: parsed.lastUsersHash || null,
        pendingQueue: Array.isArray(parsed.pendingQueue)
          ? parsed.pendingQueue
          : [],
      };
    }
  } catch {
    // ignore corrupt state
  }
  return {
    lastSyncedTimestamp: null,
    cutoffTimestamp: null,
    cutoffIstAt: null,
    recentSyncedKeys: [],
    lastSyncAt: null,
    lastUsersHash: null,
    pendingQueue: [],
  };
}

export function resetAgentStateWithCutoff(
  stateFile: string,
  archiveDir: string,
  cutoff: { cutoffTimestamp: string; cutoffIstAt: string }
): { backupFile: string; discardedCount: number; state: AgentCheckpointState } {
  const prev = loadAgentState(stateFile);
  fs.mkdirSync(archiveDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupFile = path.join(archiveDir, `essl-queue-backup-${stamp}.json`);
  fs.writeFileSync(
    backupFile,
    JSON.stringify(
      {
        archivedAt: new Date().toISOString(),
        cutoffTimestamp: cutoff.cutoffTimestamp,
        cutoffIstAt: cutoff.cutoffIstAt,
        previousState: prev,
      },
      null,
      2
    ),
    "utf-8"
  );

  const nextState: AgentCheckpointState = {
    lastSyncedTimestamp: cutoff.cutoffTimestamp,
    cutoffTimestamp: cutoff.cutoffTimestamp,
    cutoffIstAt: cutoff.cutoffIstAt,
    recentSyncedKeys: [],
    lastSyncAt: prev.lastSyncAt,
    lastUsersHash: prev.lastUsersHash,
    pendingQueue: [],
  };
  saveAgentState(stateFile, nextState);
  return {
    backupFile,
    discardedCount: prev.pendingQueue.length,
    state: nextState,
  };
}

export function saveAgentState(stateFile: string, state: AgentCheckpointState): void {
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  const tmp = `${stateFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf-8");
  fs.renameSync(tmp, stateFile);
}
