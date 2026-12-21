import "../config/env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPunchTimestamp, commitBatchToState, computeClockDriftSeconds, computeUsersSnapshotHash, formatIstTimestamp, loadAgentState, saveAgentState, selectIncrementalPunches, } from "../services/esslAgentLogic.js";
import { EsslTcpClient, fetchAllFromEsslDevice, } from "../services/esslTcpClient.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.resolve(__dirname, "../../.cache");
const STATE_FILE = path.join(CACHE_DIR, "essl-agent-state.json");
const LOCK_FILE = path.join(CACHE_DIR, "essl-agent.lock");
function acquireLock() {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    if (fs.existsSync(LOCK_FILE)) {
        try {
            const pid = Number(fs.readFileSync(LOCK_FILE, "utf-8").trim());
            if (pid && pid !== process.pid) {
                process.kill(pid, 0);
                return false;
            }
        }
        catch {
            // stale lockfile
        }
    }
    fs.writeFileSync(LOCK_FILE, String(process.pid), "utf-8");
    return true;
}
function releaseLock() {
    try {
        if (fs.existsSync(LOCK_FILE)) {
            const pid = Number(fs.readFileSync(LOCK_FILE, "utf-8").trim());
            if (pid === process.pid)
                fs.unlinkSync(LOCK_FILE);
        }
    }
    catch {
        // ignore
    }
}
let cachedToken = null;
export async function fetchWithTimeoutAndRetry(url, init, options) {
    const timeoutMs = options?.timeoutMs ?? 15000;
    const maxRetries = options?.maxRetries ?? 3;
    let lastErr;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const res = await fetch(url, {
                ...init,
                signal: AbortSignal.timeout(timeoutMs),
            });
            if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
                await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
                continue;
            }
            return res;
        }
        catch (err) {
            lastErr = err;
            if (attempt < maxRetries) {
                await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
            }
        }
    }
    throw lastErr instanceof Error ? lastErr : new Error("HTTP request failed");
}
async function getScopedAgentJwt(renderBase) {
    if (cachedToken)
        return cachedToken;
    const username = (process.env.ESSL_AGENT_USERNAME || "essl-sync-agent").trim();
    const password = (process.env.ESSL_AGENT_PASSWORD || "").trim();
    if (!password) {
        throw new Error("ESSL_AGENT_PASSWORD is not set in environment.");
    }
    const res = await fetchWithTimeoutAndRetry(`${renderBase}/api/auth/agent-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
        throw new Error(`Sync agent auth failed (${res.status})`);
    }
    const data = (await res.json());
    cachedToken = data.token;
    return cachedToken;
}
async function authedPost(renderBase, endpoint, body, options) {
    let token = await getScopedAgentJwt(renderBase);
    let res = await fetchWithTimeoutAndRetry(`${renderBase}${endpoint}`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
    }, options);
    if (res.status === 401 || res.status === 403) {
        cachedToken = null;
        token = await getScopedAgentJwt(renderBase);
        res = await fetchWithTimeoutAndRetry(`${renderBase}${endpoint}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(body),
        }, options);
    }
    return res;
}
async function authedGet(renderBase, endpoint, options) {
    let token = await getScopedAgentJwt(renderBase);
    let res = await fetchWithTimeoutAndRetry(`${renderBase}${endpoint}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
    }, options);
    if (res.status === 401 || res.status === 403) {
        cachedToken = null;
        token = await getScopedAgentJwt(renderBase);
        res = await fetchWithTimeoutAndRetry(`${renderBase}${endpoint}`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` },
        }, options);
    }
    return res;
}
let lastDeviceReadAt = null;
let lastUploadAt = null;
let latestDevicePunchAt = null;
async function runCycle(host, port, commKey, renderBase, isManualSync = false) {
    let state = loadAgentState(STATE_FILE);
    let deviceConnected = false;
    let lastError = null;
    let serialNumber = null;
    let deviceTime = null;
    let userCounts = null;
    let logCounts = null;
    let deviceReadOk = false;
    let uploadOk = true;
    let newPunchesCount = 0;
    let alreadyProcessedCount = 0;
    let fetchedUsers = [];
    let usersReadOk = false;
    // 1. Pull from local eSSL X2008 and queue any unseen records
    try {
        const { info, users, attendances } = await fetchAllFromEsslDevice(host, port, commKey);
        deviceConnected = true;
        deviceReadOk = true;
        lastDeviceReadAt = new Date().toISOString();
        serialNumber = info.serialNumber || null;
        deviceTime = info.deviceTime || null;
        userCounts = info.userCounts;
        logCounts = info.logCounts;
        fetchedUsers = users;
        usersReadOk = users.length > 0;
        if (attendances.length > 0) {
            latestDevicePunchAt = attendances
                .map((a) => buildPunchTimestamp(a))
                .sort()
                .at(-1) ?? latestDevicePunchAt;
        }
        const newOnes = selectIncrementalPunches(attendances, state, 1440);
        newPunchesCount = newOnes.length;
        alreadyProcessedCount = Math.max(0, attendances.length - newOnes.length);
        if (!state.lastSyncAt || newOnes.length > 0 || isManualSync) {
            console.log(`[Agent] Device read ok: serial=${serialNumber || "unknown"}, users=${users.length}, logs=${attendances.length}, new=${newOnes.length}${isManualSync ? " (manual)" : ""}`);
        }
        if (newOnes.length > 0) {
            state = {
                ...state,
                pendingQueue: [...state.pendingQueue, ...newOnes],
            };
            saveAgentState(STATE_FILE, state);
            console.log(`[Agent] Queued ${newOnes.length} new punch(es) from eSSL ${host}.`);
        }
    }
    catch (err) {
        lastError = err instanceof Error ? err.message : "eSSL device unreachable";
        console.warn(`[Agent] eSSL read error: ${lastError}`);
    }
    // 2. Upload pendingQueue to Render HTTPS in batches; commit checkpoint ONLY if PostgreSQL committed
    if (state.pendingQueue.length > 0) {
        try {
            const CHUNK = 100;
            while (state.pendingQueue.length > 0) {
                const batch = state.pendingQueue.slice(0, CHUNK);
                const rawText = batch
                    .map((p) => `${p.deviceUserId},${buildPunchTimestamp(p)},${p.punchType},${p.verifyMode},${p.inOutState ?? ""}`)
                    .join("\n");
                const res = await authedPost(renderBase, "/api/biometric/import-logs", {
                    rawText,
                    deviceId: serialNumber || "TDBD241501504",
                }, { timeoutMs: 60000, maxRetries: 2 });
                if (!res.ok) {
                    throw new Error(`Render upload rejected (${res.status})`);
                }
                const body = (await res.json());
                if (body.storageBackend !== "postgresql" || body.committed !== true) {
                    throw new Error(`Server did not confirm PostgreSQL commit (backend=${body.storageBackend || "unknown"})`);
                }
                state = commitBatchToState(state, batch);
                lastUploadAt = new Date().toISOString();
                saveAgentState(STATE_FILE, state);
                console.log(`[Agent] Committed ${batch.length} punch(es) to PostgreSQL. Remaining queue=${state.pendingQueue.length}`);
            }
        }
        catch (err) {
            uploadOk = false;
            lastError = err instanceof Error ? err.message : "Render upload failed";
            console.warn(`[Agent] Upload paused (queued=${state.pendingQueue.length}): ${lastError}`);
        }
    }
    // 2b. Sync enrolled users only when a complete non-empty snapshot differs from lastUsersHash
    if (usersReadOk) {
        const nextHash = computeUsersSnapshotHash(fetchedUsers);
        if (nextHash !== state.lastUsersHash) {
            try {
                const res = await authedPost(renderBase, "/api/biometric/sync-users", {
                    deviceId: serialNumber || "TDBD241501504",
                    isCompleteSnapshot: true,
                    users: fetchedUsers,
                });
                if (!res.ok) {
                    throw new Error(`User sync rejected (${res.status})`);
                }
                const body = (await res.json());
                if (body.storageBackend !== "postgresql" || body.committed !== true) {
                    throw new Error("User sync did not confirm PostgreSQL commit");
                }
                state = { ...state, lastUsersHash: nextHash };
                saveAgentState(STATE_FILE, state);
                console.log(`[Agent] Synced ${fetchedUsers.length} device users (inserted=${body.inserted}, updated=${body.updated}, inactivated=${body.inactivated}).`);
            }
            catch (err) {
                lastError = err instanceof Error ? err.message : "User sync failed";
                console.warn(`[Agent] User sync error: ${lastError}`);
            }
        }
    }
    // 2c. Push pending admin name updates to eSSL X2008 (two-way name sync)
    if (deviceConnected) {
        try {
            const pendingRes = await authedGet(renderBase, "/api/biometric/pending-name-updates");
            if (pendingRes.ok) {
                const pendingBody = (await pendingRes.json());
                const updates = pendingBody.updates || [];
                if (updates.length > 0) {
                    const client = new EsslTcpClient(host, port, commKey, 10000);
                    try {
                        await client.connect();
                        for (const u of updates) {
                            try {
                                const { verified, user } = await client.updateUserName(u.biometricPin, u.adminDisplayName);
                                await authedPost(renderBase, `/api/biometric/device-users/${u.id}/name-sync-result`, verified
                                    ? { status: "synced", deviceName: user.name }
                                    : {
                                        status: "failed",
                                        error: `Device read-back mismatch: got "${user.name}"`,
                                    });
                                if (verified) {
                                    state = { ...state, lastUsersHash: null };
                                    saveAgentState(STATE_FILE, state);
                                    console.log(`[Agent] Updated device name for PIN ${u.biometricPin} -> "${user.name}" (verified)`);
                                }
                            }
                            catch (err) {
                                const msg = err instanceof Error ? err.message : "Device write failed";
                                await authedPost(renderBase, `/api/biometric/device-users/${u.id}/name-sync-result`, { status: "failed", error: msg }).catch(() => undefined);
                            }
                        }
                    }
                    finally {
                        await client.disconnect().catch(() => undefined);
                    }
                }
            }
        }
        catch (err) {
            console.warn(`[Agent] Pending name sync check failed:`, err instanceof Error ? err.message : err);
        }
    }
    // 3. Report live heartbeat to Render
    let syncRequested = false;
    try {
        const syncResult = isManualSync
            ? {
                ok: deviceReadOk && uploadOk,
                newPunches: newPunchesCount,
                alreadyProcessed: alreadyProcessedCount,
                deviceReadOk,
                uploadOk,
                message: !deviceReadOk
                    ? "Agent Online — Biometric Device Unreachable."
                    : !uploadOk
                        ? "Device Read Successful — Backend Upload Failed."
                        : `Sync Successful — ${newPunchesCount} new punches downloaded, ${alreadyProcessedCount} already processed.`,
                error: lastError,
                completedAt: new Date().toISOString(),
            }
            : undefined;
        const laptopTimeIst = formatIstTimestamp(new Date());
        const clockDriftSeconds = computeClockDriftSeconds(deviceTime, laptopTimeIst);
        const hbRes = await authedPost(renderBase, "/api/biometric/agent-heartbeat", {
            deviceConnected,
            pendingQueueCount: state.pendingQueue.length,
            lastSyncAt: state.lastSyncAt,
            lastDeviceReadAt,
            lastUploadAt,
            latestDevicePunchAt,
            lastError,
            serialNumber,
            deviceTime,
            laptopTimeIst,
            clockDriftSeconds,
            userCounts,
            logCounts,
            syncResult,
        });
        if (hbRes.ok) {
            const hbBody = (await hbRes.json());
            syncRequested = Boolean(hbBody.syncRequested);
        }
    }
    catch (err) {
        console.warn("[Agent] Heartbeat failed:", err instanceof Error ? err.message : err);
    }
    return syncRequested;
}
async function main() {
    if (!acquireLock()) {
        console.error("[Agent] Another essl-agent instance is already running. Exiting.");
        process.exit(0);
    }
    const host = process.env.ESSL_DEVICE_IP || "192.168.1.201";
    const port = Number(process.env.ESSL_DEVICE_PORT || 4370);
    const commKey = Number(process.env.ESSL_COMM_KEY || 0);
    const pollMs = Math.max(15000, Number(process.env.ESSL_POLL_INTERVAL_MS || 45000));
    const renderBase = (process.env.RENDER_BACKEND_URL || "https://vs-garments-backend.onrender.com").replace(/\/+$/, "");
    console.log(`[Agent] Starting VS Garments eSSL Sync Agent (${host}:${port} -> ${renderBase}, interval=${pollMs / 1000}s)`);
    let stopping = false;
    let cycleInFlight = false;
    const stop = () => {
        stopping = true;
        releaseLock();
        process.exit(0);
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    let nextIsManual = false;
    while (!stopping) {
        if (!cycleInFlight) {
            cycleInFlight = true;
            try {
                const wantsSync = await runCycle(host, port, commKey, renderBase, nextIsManual);
                nextIsManual = wantsSync;
                if (wantsSync && !stopping) {
                    continue;
                }
            }
            finally {
                cycleInFlight = false;
            }
        }
        if (!stopping) {
            await new Promise((r) => setTimeout(r, pollMs));
        }
    }
}
// Only execute loop when run directly as CLI script
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch((err) => {
        console.error("[Agent] Fatal error:", err);
        releaseLock();
        process.exit(1);
    });
}
