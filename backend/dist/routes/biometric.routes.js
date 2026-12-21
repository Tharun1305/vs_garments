import net from "node:net";
import os from "node:os";
import { Router } from "express";
import { z } from "zod";
import { db } from "../config/database.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getBiometricStoreStatus, getWeeklyReportsFromStore, parseEsslRawText, processAndStoreEsslPunches, syncStateToStore, verifyAndRecalculateAttendance, } from "../services/esslSyncService.js";
import { syncEsslDeviceToDatabase, } from "../services/esslDeviceSync.js";
import { testEsslDeviceConnection } from "../services/esslTcpClient.js";
import { listDeviceUsersFromPostgres, mapDeviceUserToEmployee, registerAndLinkDeviceUser, registerAllUnmappedDeviceUsers, syncDeviceUsersToPostgres, } from "../services/esslUserSync.js";
import { DEFAULT_SHIFT_WAGE_RULES, calculateDailyWagesFromPunches, } from "../services/wageCalculator.js";
export const biometricRouter = Router();
/**
 * eSSL ADMS iClock Push Receiver (standard GET handshake + POST ATTLOG).
 * Kept separate from admin JWT auth because the eSSL device cannot log in as a user.
 */
async function isAuthorizedDeviceSn(sn) {
    const clean = sn.trim();
    if (!clean)
        return false;
    const envAllowed = (process.env.ESSL_ALLOWED_SNS || "TDBD241501504,ESSL-VSG-01")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    if (envAllowed.includes(clean))
        return true;
    const pool = db.getPool();
    if (!pool)
        return false;
    const res = await pool.query(`SELECT 1 FROM biometric_devices WHERE device_id = $1 LIMIT 1`, [clean]);
    return (res.rowCount ?? 0) > 0;
}
biometricRouter.get("/iclock/cdata", async (req, res, next) => {
    try {
        const sn = typeof req.query.SN === "string" ? req.query.SN : "";
        if (sn && !(await isAuthorizedDeviceSn(sn))) {
            res.status(403).type("text/plain").send("ERR: UNKNOWN SN");
            return;
        }
        res.type("text/plain").send("OK");
    }
    catch (err) {
        next(err);
    }
});
biometricRouter.get("/iclock/getrequest", async (req, res, next) => {
    try {
        const sn = typeof req.query.SN === "string" ? req.query.SN : "";
        if (sn && !(await isAuthorizedDeviceSn(sn))) {
            res.status(403).type("text/plain").send("ERR: UNKNOWN SN");
            return;
        }
        res.type("text/plain").send("OK");
    }
    catch (err) {
        next(err);
    }
});
biometricRouter.post("/iclock/devicecmd", async (req, res, next) => {
    try {
        const sn = typeof req.query.SN === "string" ? req.query.SN : "";
        if (sn && !(await isAuthorizedDeviceSn(sn))) {
            res.status(403).type("text/plain").send("ERR: UNKNOWN SN");
            return;
        }
        res.type("text/plain").send("OK");
    }
    catch (err) {
        next(err);
    }
});
biometricRouter.post("/iclock/cdata", async (req, res, next) => {
    try {
        const rawText = typeof req.body === "string" ? req.body : "";
        const sn = typeof req.query.SN === "string" ? req.query.SN : "";
        if (!sn || !(await isAuthorizedDeviceSn(sn))) {
            res.status(403).type("text/plain").send("ERR: UNKNOWN SN");
            return;
        }
        const table = typeof req.query.table === "string" ? req.query.table.toUpperCase() : "ATTLOG";
        if (table !== "ATTLOG") {
            res.type("text/plain").send("OK");
            return;
        }
        const punches = parseEsslRawText(rawText);
        if (punches.length > 0) {
            await processAndStoreEsslPunches(punches, sn);
        }
        res.type("text/plain").send(`OK: ${punches.length}`);
    }
    catch (err) {
        next(err);
    }
});
// Protect all routes after /iclock/* with JWT authentication
biometricRouter.use(requireAuth);
const adminOnly = requireRole(["admin"]);
const agentOrAdmin = requireRole(["admin", "sync_agent"]);
const agentTelemetry = {
    lastSyncAt: null,
    lastAttemptAt: null,
    lastDeviceReadAt: null,
    lastUploadAt: null,
    latestDevicePunchAt: null,
    deviceConnected: false,
    pendingQueueCount: 0,
    lastError: null,
    serialNumber: null,
    deviceTime: null,
    laptopTimeIst: null,
    clockDriftSeconds: null,
    userCounts: null,
    logCounts: null,
    pendingSyncRequestedAt: null,
    lastManualSyncResult: null,
};
function isAgentOnline(lastAttemptAt) {
    if (!lastAttemptAt)
        return false;
    const ts = Date.parse(lastAttemptAt);
    if (!Number.isFinite(ts))
        return false;
    return Date.now() - ts < 120_000;
}
function isAllowedPrivateLanIpv4(ip) {
    const trimmed = ip.trim();
    if (!net.isIPv4(trimmed))
        return false;
    const parts = trimmed.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
        return false;
    }
    const [a, b] = parts;
    // Allow only RFC-1918 private LAN ranges (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16)
    // Rejects loopback (127.x), link-local/metadata (169.254.x), 0.0.0.0, multicast, and public IPs.
    if (a === 10)
        return true;
    if (a === 172 && b >= 16 && b <= 31)
        return true;
    if (a === 192 && b === 168)
        return true;
    return false;
}
const deviceIpSchema = z
    .string()
    .trim()
    .refine(isAllowedPrivateLanIpv4, {
    message: "Device IP must be a valid private LAN IPv4 address (e.g. 192.168.1.201)",
});
const devicePortSchema = z
    .number()
    .int()
    .min(4370, "Port must be in the allowed eSSL range (4370-4379)")
    .max(4379, "Port must be in the allowed eSSL range (4370-4379)");
function getActiveLanInterface() {
    const interfaces = os.networkInterfaces();
    for (const [name, addrs] of Object.entries(interfaces)) {
        if (!addrs)
            continue;
        for (const addr of addrs) {
            if (addr.family === "IPv4" && !addr.internal) {
                const parts = addr.address.split(".");
                const suggestedRouterIp = parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.1` : "192.168.1.1";
                return {
                    hostIp: addr.address,
                    netmask: addr.netmask || "255.255.255.0",
                    suggestedRouterIp,
                    interfaceName: name,
                };
            }
        }
    }
    return null;
}
biometricRouter.get("/network-info", adminOnly, (_req, res) => {
    const lan = getActiveLanInterface();
    if (!lan) {
        res.json({
            detected: false,
            hostIp: null,
            netmask: null,
            suggestedRouterIp: "192.168.1.1",
            interfaceName: null,
        });
        return;
    }
    res.json({
        detected: true,
        ...lan,
    });
});
biometricRouter.get("/status", adminOnly, async (_req, res, next) => {
    try {
        const status = await getBiometricStoreStatus();
        let totalStoredPunches = 0;
        let latestDbPunchAt = null;
        let duplicateCount = 0;
        let unmappedCount = 0;
        const pool = db.getPool();
        if (pool) {
            const punchStats = await pool.query(`SELECT count(*)::int AS total_cnt,
                TO_CHAR(MAX(punch_time) AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS') AS latest_ist
         FROM biometric_punch_logs`);
            if (punchStats.rows[0]) {
                totalStoredPunches = Number(punchStats.rows[0].total_cnt || 0);
                latestDbPunchAt = punchStats.rows[0].latest_ist || null;
            }
            const dupRes = await pool.query(`SELECT count(*)::int AS dup_cnt FROM (
           SELECT employee_id, punch_time
           FROM biometric_punch_logs
           GROUP BY employee_id, punch_time
           HAVING count(*) > 1
         ) d`);
            duplicateCount = Number(dupRes.rows[0]?.dup_cnt || 0);
            const unmappedRes = await pool.query(`SELECT count(*)::int AS unmapped_cnt
         FROM biometric_device_users
         WHERE mapping_status <> 'Mapped'`);
            unmappedCount = Number(unmappedRes.rows[0]?.unmapped_cnt || 0);
            if (!agentTelemetry.lastSyncAt) {
                const devRes = await pool.query(`SELECT last_sync, total_punch_records FROM biometric_devices ORDER BY id ASC LIMIT 1`);
                if (devRes.rows[0]) {
                    agentTelemetry.lastSyncAt = devRes.rows[0].last_sync
                        ? devRes.rows[0].last_sync.toISOString()
                        : null;
                    if (agentTelemetry.logCounts === null) {
                        agentTelemetry.logCounts = Number(devRes.rows[0].total_punch_records || 0);
                    }
                }
            }
        }
        const agentOnline = isAgentOnline(agentTelemetry.lastAttemptAt);
        const deviceReachable = agentOnline && agentTelemetry.deviceConnected;
        const clockDriftWarning = agentTelemetry.clockDriftSeconds != null &&
            Math.abs(agentTelemetry.clockDriftSeconds) > 180;
        const reconciliationStatus = !agentOnline
            ? "Agent Offline"
            : !deviceReachable
                ? "Device Offline"
                : agentTelemetry.pendingQueueCount > 0
                    ? "Upload Pending"
                    : agentTelemetry.lastError
                        ? "Sync Failed"
                        : clockDriftWarning
                            ? "Clock Drift Warning"
                            : duplicateCount > 0
                                ? "Punch Count Mismatch"
                                : unmappedCount > 0
                                    ? "Unmapped Users"
                                    : "Healthy";
        res.json({
            ...status,
            agentTelemetry: {
                ...agentTelemetry,
                agentOnline,
                deviceReachable,
                clockDriftWarning,
                duplicateCount,
                unmappedCount,
                reconciliationStatus,
                ntpStatus: "Configured (in.pool.ntp.org) — not readable via TCP",
                syncRequested: Boolean(agentTelemetry.pendingSyncRequestedAt),
                totalStoredPunches,
                latestDbPunchAt,
            },
        });
    }
    catch (err) {
        next(err);
    }
});
const heartbeatSchema = z.object({
    deviceConnected: z.boolean(),
    pendingQueueCount: z.number().int().min(0).default(0),
    lastSyncAt: z.string().nullable().optional(),
    lastDeviceReadAt: z.string().nullable().optional(),
    lastUploadAt: z.string().nullable().optional(),
    latestDevicePunchAt: z.string().max(40).nullable().optional(),
    lastError: z.string().max(400).nullable().optional(),
    serialNumber: z.string().max(80).nullable().optional(),
    deviceTime: z.string().max(40).nullable().optional(),
    laptopTimeIst: z.string().max(40).nullable().optional(),
    clockDriftSeconds: z.number().int().min(-86400).max(86400).nullable().optional(),
    userCounts: z.number().int().min(0).nullable().optional(),
    logCounts: z.number().int().min(0).nullable().optional(),
    syncResult: z
        .object({
        ok: z.boolean(),
        newPunches: z.number().int().min(0),
        alreadyProcessed: z.number().int().min(0),
        deviceReadOk: z.boolean(),
        uploadOk: z.boolean(),
        message: z.string().max(400),
        error: z.string().max(400).nullable().optional(),
        completedAt: z.string(),
    })
        .nullable()
        .optional(),
});
biometricRouter.post("/agent-heartbeat", agentOrAdmin, async (req, res) => {
    const parsed = heartbeatSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid heartbeat payload" });
        return;
    }
    agentTelemetry.lastAttemptAt = new Date().toISOString();
    agentTelemetry.deviceConnected = parsed.data.deviceConnected;
    agentTelemetry.pendingQueueCount = parsed.data.pendingQueueCount;
    agentTelemetry.lastError = parsed.data.lastError ?? null;
    if (parsed.data.lastSyncAt)
        agentTelemetry.lastSyncAt = parsed.data.lastSyncAt;
    if (parsed.data.lastDeviceReadAt)
        agentTelemetry.lastDeviceReadAt = parsed.data.lastDeviceReadAt;
    if (parsed.data.lastUploadAt)
        agentTelemetry.lastUploadAt = parsed.data.lastUploadAt;
    if (parsed.data.latestDevicePunchAt !== undefined) {
        agentTelemetry.latestDevicePunchAt = parsed.data.latestDevicePunchAt;
    }
    if (parsed.data.serialNumber !== undefined)
        agentTelemetry.serialNumber = parsed.data.serialNumber;
    if (parsed.data.deviceTime !== undefined)
        agentTelemetry.deviceTime = parsed.data.deviceTime;
    if (parsed.data.laptopTimeIst !== undefined)
        agentTelemetry.laptopTimeIst = parsed.data.laptopTimeIst;
    if (parsed.data.clockDriftSeconds !== undefined)
        agentTelemetry.clockDriftSeconds = parsed.data.clockDriftSeconds;
    if (parsed.data.userCounts !== undefined)
        agentTelemetry.userCounts = parsed.data.userCounts;
    if (parsed.data.logCounts !== undefined)
        agentTelemetry.logCounts = parsed.data.logCounts;
    if (parsed.data.syncResult) {
        agentTelemetry.lastManualSyncResult = parsed.data.syncResult;
        agentTelemetry.pendingSyncRequestedAt = null;
    }
    const pool = db.getPool();
    if (pool) {
        const devStatus = parsed.data.deviceConnected
            ? "Connected"
            : parsed.data.lastError
                ? "Error"
                : "Disconnected";
        await pool
            .query(`UPDATE biometric_devices
         SET status = $1,
             last_sync = COALESCE($2::timestamptz, last_sync),
             total_punch_records = COALESCE($3::int, total_punch_records),
             updated_at = NOW()
         WHERE device_id = 'ESSL-VSG-01' OR id = 'DEV-1'`, [devStatus, parsed.data.lastSyncAt ?? null, parsed.data.logCounts ?? null])
            .catch(() => undefined);
    }
    const agentOnline = true;
    const deviceReachable = parsed.data.deviceConnected;
    res.json({
        ok: true,
        syncRequested: Boolean(agentTelemetry.pendingSyncRequestedAt),
        agentTelemetry: {
            ...agentTelemetry,
            agentOnline,
            deviceReachable,
            syncRequested: Boolean(agentTelemetry.pendingSyncRequestedAt),
        },
    });
});
biometricRouter.post("/request-sync", adminOnly, (_req, res) => {
    const agentOnline = isAgentOnline(agentTelemetry.lastAttemptAt);
    if (!agentOnline) {
        res.json({
            ok: false,
            state: "agent_offline",
            agentOnline: false,
            deviceReachable: false,
            error: "Local eSSL Agent Offline — Start the agent on the factory laptop.",
        });
        return;
    }
    agentTelemetry.pendingSyncRequestedAt = new Date().toISOString();
    res.json({
        ok: true,
        state: "queued",
        agentOnline: true,
        deviceReachable: agentTelemetry.deviceConnected,
        requestedAt: agentTelemetry.pendingSyncRequestedAt,
        message: agentTelemetry.deviceConnected
            ? "Sync requested from local eSSL agent. Waiting for completion..."
            : "Agent Online — Biometric Device Unreachable. Asking agent to retry...",
    });
});
const calculateWagesSchema = z.object({
    punches: z
        .array(z.object({
        employeeId: z.string().min(1).max(30),
        workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    }))
        .max(5000),
});
biometricRouter.get("/wage-rules", adminOnly, (_req, res) => {
    res.json({
        currency: "INR",
        mode: "two-punch-strict",
        rules: DEFAULT_SHIFT_WAGE_RULES,
        examples: [
            { checkIn: "08:30", checkOut: "17:30", dailyWage: 420, label: "Day Shift" },
            { checkIn: "08:45", checkOut: "18:00", dailyWage: 420, label: "Day Shift" },
            { checkIn: "09:00", checkOut: "20:00", dailyWage: 420, label: "Day Shift" },
            { checkIn: "08:30", checkOut: "20:30", dailyWage: 550, label: "Full Day" },
            { checkIn: "08:45", checkOut: "21:00", dailyWage: 550, label: "Full Day" },
            { checkIn: "09:00", checkOut: "22:00", dailyWage: 550, label: "Full Day" },
        ],
    });
});
biometricRouter.post("/calculate-wages", adminOnly, async (req, res, next) => {
    try {
        const parsed = calculateWagesSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({
                error: "Invalid punch payload",
                details: parsed.error.flatten(),
            });
            return;
        }
        const calculated = calculateDailyWagesFromPunches(parsed.data.punches);
        const { backend } = await processAndStoreEsslPunches(parsed.data.punches);
        const pool = db.getPool();
        let persistedToPostgres = false;
        if (pool) {
            for (const row of calculated) {
                await pool.query(`INSERT INTO attendance_wages (
             employee_id, work_date, check_in, check_out, status, source,
             shift1_completed, shift2_completed, shift1_pay, shift2_pay,
             daily_wage, missing_punch
           ) VALUES ($1, $2, $3, $4, 'Present', 'Biometric', $5, $6, $7, $8, $9, $10)
           ON CONFLICT (employee_id, work_date) DO UPDATE SET
             check_in = EXCLUDED.check_in,
             check_out = EXCLUDED.check_out,
             shift1_completed = EXCLUDED.shift1_completed,
             shift2_completed = EXCLUDED.shift2_completed,
             shift1_pay = EXCLUDED.shift1_pay,
             shift2_pay = EXCLUDED.shift2_pay,
             daily_wage = EXCLUDED.daily_wage,
             missing_punch = EXCLUDED.missing_punch,
             updated_at = NOW()
           WHERE attendance_wages.corrected_by_admin = FALSE`, [
                    row.employeeId,
                    row.workDate,
                    row.checkIn,
                    row.checkOut,
                    row.shift1Completed,
                    row.shift2Completed,
                    row.shift1Pay,
                    row.shift2Pay,
                    row.dailyWage,
                    row.missingPunch,
                ]);
            }
            persistedToPostgres = true;
        }
        const totalPayable = calculated.reduce((sum, r) => sum + r.dailyWage, 0);
        res.json({
            count: calculated.length,
            totalPayable,
            missingPunchCount: calculated.filter((r) => r.missingPunch).length,
            pendingVerificationCount: calculated.filter((r) => r.pendingVerification)
                .length,
            persistedToPostgres,
            storageBackend: backend,
            records: calculated,
        });
    }
    catch (err) {
        next(err);
    }
});
/**
 * eSSL ADMS / Push Attendance Endpoint & Raw Export Log Importer
 * Accepts either plain text eSSL ADMS/DAT/CSV lines or JSON { rawText, deviceId }.
 */
biometricRouter.post("/import-logs", agentOrAdmin, async (req, res, next) => {
    try {
        const rawText = typeof req.body === "string"
            ? req.body
            : typeof req.body?.rawText === "string"
                ? req.body.rawText
                : "";
        const deviceId = typeof req.body?.deviceId === "string" ? req.body.deviceId : "ESSL-VSG-01";
        const punches = parseEsslRawText(rawText);
        if (punches.length === 0) {
            res.status(400).json({
                error: "No valid attendance punches found. Expected lines like: VSG001,2026-12-09 08:45:00",
            });
            return;
        }
        if (!db.getPool()) {
            res.status(503).json({
                error: "PostgreSQL unavailable; attendance not persisted",
                storageBackend: "unavailable",
                committed: false,
            });
            return;
        }
        const result = await processAndStoreEsslPunches(punches, deviceId, {
            requirePostgres: true,
        });
        agentTelemetry.lastAttemptAt = new Date().toISOString();
        agentTelemetry.lastSyncAt = agentTelemetry.lastAttemptAt;
        agentTelemetry.deviceConnected = true;
        agentTelemetry.lastError = null;
        res.json({
            received: result.received,
            persisted: result.persisted,
            duplicated: result.duplicated,
            unmapped: result.unmapped,
            committed: result.committed,
            importedPunches: punches.length,
            processedDays: result.processed.length,
            unmappedPins: result.unmappedPins,
            storageBackend: result.backend,
            records: result.processed,
        });
    }
    catch (err) {
        if (err instanceof Error && err.message === "POSTGRES_UNAVAILABLE") {
            res.status(503).json({
                error: "PostgreSQL unavailable; attendance not persisted",
                storageBackend: "unavailable",
                committed: false,
            });
            return;
        }
        next(err);
    }
});
biometricRouter.get("/unmapped-punches", adminOnly, async (_req, res, next) => {
    try {
        const pool = db.getPool();
        if (!pool) {
            res.status(503).json({ error: "PostgreSQL unavailable" });
            return;
        }
        const r = await pool.query(`SELECT biometric_id AS pin,
              MAX(employee_name) AS "deviceName",
              COUNT(*)::int AS "punchCount",
              MIN(punch_time) AS "firstPunch",
              MAX(punch_time) AS "lastPunch"
       FROM biometric_punch_logs
       WHERE employee_id LIKE 'UNMAPPED:%'
       GROUP BY biometric_id
       ORDER BY biometric_id ASC`);
        res.json({ unmappedPins: r.rows });
    }
    catch (err) {
        next(err);
    }
});
const syncUsersSchema = z.object({
    deviceId: z.string().min(1).max(50).default("TDBD241501504"),
    isCompleteSnapshot: z.boolean().default(false),
    users: z
        .array(z.object({
        uid: z.number().int().min(0),
        role: z.number().int().min(0).default(0),
        userId: z.string().min(1).max(30),
        name: z.string().max(120).default(""),
        hasPassword: z.boolean().default(false),
        cardNumber: z.string().max(40).default(""),
    }))
        .max(5000),
});
biometricRouter.post("/sync-users", agentOrAdmin, async (req, res, next) => {
    const parsed = syncUsersSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid device users payload", details: parsed.error.flatten() });
        return;
    }
    if (parsed.data.users.length === 0) {
        res.status(400).json({
            error: "Refusing empty device users snapshot to protect existing enrolled records",
            committed: false,
        });
        return;
    }
    try {
        const result = await syncDeviceUsersToPostgres(parsed.data);
        res.json(result);
    }
    catch (err) {
        if (err instanceof Error && err.message === "POSTGRES_UNAVAILABLE") {
            res.status(503).json({
                error: "PostgreSQL unavailable; device users not persisted",
                storageBackend: "unavailable",
                committed: false,
            });
            return;
        }
        next(err);
    }
});
biometricRouter.get("/device-users", adminOnly, async (req, res, next) => {
    try {
        const deviceId = typeof req.query.deviceId === "string" ? req.query.deviceId : undefined;
        const data = await listDeviceUsersFromPostgres(deviceId);
        res.json(data);
    }
    catch (err) {
        if (err instanceof Error && err.message === "POSTGRES_UNAVAILABLE") {
            res.status(503).json({ error: "PostgreSQL unavailable" });
            return;
        }
        next(err);
    }
});
biometricRouter.post("/device-users/register-all", adminOnly, async (req, res, next) => {
    try {
        const actor = req.user?.username || "admin";
        const result = await registerAllUnmappedDeviceUsers(actor);
        res.json(result);
    }
    catch (err) {
        if (err instanceof Error && err.message === "POSTGRES_UNAVAILABLE") {
            res.status(503).json({ error: "PostgreSQL unavailable" });
            return;
        }
        next(err);
    }
});
biometricRouter.post("/device-users/:id/register", adminOnly, async (req, res, next) => {
    const rowId = Number(req.params.id);
    if (!Number.isInteger(rowId) || rowId <= 0) {
        res.status(400).json({ error: "Valid device user id is required" });
        return;
    }
    try {
        const actor = req.user?.username || "admin";
        const result = await registerAndLinkDeviceUser(rowId, actor);
        res.json(result);
    }
    catch (err) {
        if (err instanceof Error && err.message === "POSTGRES_UNAVAILABLE") {
            res.status(503).json({ error: "PostgreSQL unavailable" });
            return;
        }
        if (err instanceof Error && err.message === "DEVICE_USER_NOT_FOUND") {
            res.status(404).json({ error: "Device user not found" });
            return;
        }
        next(err);
    }
});
biometricRouter.post("/device-users/:id/map", adminOnly, async (req, res, next) => {
    const rowId = Number(req.params.id);
    const employeeId = typeof req.body?.employeeId === "string" ? req.body.employeeId.trim() : "";
    if (!Number.isInteger(rowId) || rowId <= 0 || !employeeId) {
        res.status(400).json({ error: "Valid device user id and employeeId are required" });
        return;
    }
    try {
        const result = await mapDeviceUserToEmployee(rowId, employeeId);
        res.json(result);
    }
    catch (err) {
        if (err instanceof Error && err.message === "POSTGRES_UNAVAILABLE") {
            res.status(503).json({ error: "PostgreSQL unavailable" });
            return;
        }
        if (err instanceof Error && err.message === "EMPLOYEE_NOT_FOUND") {
            res.status(404).json({ error: "Employee not found" });
            return;
        }
        if (err instanceof Error && err.message === "DEVICE_USER_NOT_FOUND") {
            res.status(404).json({ error: "Device user not found" });
            return;
        }
        next(err);
    }
});
biometricRouter.patch("/device-users/:id/name", adminOnly, async (req, res, next) => {
    const rowId = Number(req.params.id);
    const displayName = typeof req.body?.adminDisplayName === "string"
        ? req.body.adminDisplayName.trim()
        : "";
    if (!Number.isInteger(rowId) || rowId <= 0 || !displayName || displayName.length > 120) {
        res.status(400).json({ error: "Valid device user id and non-empty adminDisplayName (<=120 chars) required" });
        return;
    }
    try {
        const pool = db.getPool();
        if (!pool) {
            res.status(503).json({ error: "PostgreSQL unavailable" });
            return;
        }
        const actor = req.user?.username || "admin";
        const upd = await pool.query(`UPDATE biometric_device_users
       SET admin_display_name = $1,
           device_sync_status = 'pending',
           device_sync_error = NULL,
           name_updated_by = $2,
           name_updated_at = NOW(),
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, biometric_pin AS "biometricPin", device_name AS "deviceName",
                 admin_display_name AS "adminDisplayName",
                 device_sync_status AS "deviceSyncStatus",
                 name_updated_by AS "nameUpdatedBy",
                 name_updated_at AS "nameUpdatedAt"`, [displayName, actor, rowId]);
        if (upd.rowCount === 0) {
            res.status(404).json({ error: "Device user not found" });
            return;
        }
        await pool
            .query(`INSERT INTO audit_logs (actor, action, entity_type, entity_id, details)
         VALUES ($1, 'BIOMETRIC_USER_NAME_UPDATED', 'biometric_device_user', $2, $3::jsonb)`, [
            actor,
            String(rowId),
            JSON.stringify({
                biometricPin: upd.rows[0].biometricPin,
                adminDisplayName: displayName,
                deviceSyncStatus: "pending",
            }),
        ])
            .catch(() => undefined);
        res.json({ ok: true, user: upd.rows[0] });
    }
    catch (err) {
        next(err);
    }
});
biometricRouter.get("/pending-name-updates", agentOrAdmin, async (_req, res, next) => {
    try {
        const pool = db.getPool();
        if (!pool) {
            res.status(503).json({ error: "PostgreSQL unavailable" });
            return;
        }
        const q = await pool.query(`SELECT id, device_id AS "deviceId", device_uid AS "deviceUid",
              biometric_pin AS "biometricPin", device_name AS "deviceName",
              admin_display_name AS "adminDisplayName",
              device_sync_status AS "deviceSyncStatus"
       FROM biometric_device_users
       WHERE device_status = 'Active'
         AND admin_display_name IS NOT NULL
         AND TRIM(admin_display_name) <> ''
         AND device_sync_status IN ('pending', 'failed')
       ORDER BY name_updated_at ASC NULLS LAST, id ASC`);
        res.json({ updates: q.rows });
    }
    catch (err) {
        next(err);
    }
});
const nameSyncResultSchema = z.object({
    status: z.enum(["synced", "failed"]),
    deviceName: z.string().max(120).optional(),
    error: z.string().max(500).optional(),
});
biometricRouter.post("/device-users/:id/name-sync-result", agentOrAdmin, async (req, res, next) => {
    const rowId = Number(req.params.id);
    const parsed = nameSyncResultSchema.safeParse(req.body);
    if (!Number.isInteger(rowId) || rowId <= 0 || !parsed.success) {
        res.status(400).json({ error: "Valid device user id and sync result payload required" });
        return;
    }
    try {
        const pool = db.getPool();
        if (!pool) {
            res.status(503).json({ error: "PostgreSQL unavailable" });
            return;
        }
        const { status, deviceName, error } = parsed.data;
        const upd = await pool.query(status === "synced"
            ? `UPDATE biometric_device_users
           SET device_sync_status = 'synced',
               device_sync_error = NULL,
               device_synced_at = NOW(),
               device_name = COALESCE(NULLIF(TRIM($1), ''), device_name),
               updated_at = NOW()
           WHERE id = $2
           RETURNING id, biometric_pin AS "biometricPin", device_sync_status AS "deviceSyncStatus"`
            : `UPDATE biometric_device_users
           SET device_sync_status = 'failed',
               device_sync_error = $1,
               updated_at = NOW()
           WHERE id = $2
           RETURNING id, biometric_pin AS "biometricPin", device_sync_status AS "deviceSyncStatus"`, [status === "synced" ? (deviceName ?? "") : (error || "Device write failed"), rowId]);
        if (upd.rowCount === 0) {
            res.status(404).json({ error: "Device user not found" });
            return;
        }
        res.json({ ok: true, user: upd.rows[0] });
    }
    catch (err) {
        next(err);
    }
});
biometricRouter.post("/sync-state", adminOnly, async (req, res, next) => {
    try {
        const attendanceRecords = Array.isArray(req.body?.attendanceRecords)
            ? req.body.attendanceRecords
            : [];
        const weeklyReports = Array.isArray(req.body?.weeklyReports)
            ? req.body.weeklyReports
            : [];
        const result = await syncStateToStore(attendanceRecords, weeklyReports);
        res.json({
            ok: true,
            ...result,
            syncedAttendance: attendanceRecords.length,
            syncedWeeklyReports: weeklyReports.length,
        });
    }
    catch (err) {
        next(err);
    }
});
biometricRouter.get("/weekly-reports", adminOnly, async (_req, res, next) => {
    try {
        const data = await getWeeklyReportsFromStore();
        res.json(data);
    }
    catch (err) {
        next(err);
    }
});
const verifySchema = z.object({
    employeeId: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    checkIn: z.string().optional(),
    checkOut: z.string().optional(),
    status: z.string().optional(),
    approvedWage: z.number().min(0).max(5000).optional(),
    notes: z.string().optional(),
});
biometricRouter.post("/verify-attendance", adminOnly, async (req, res, next) => {
    try {
        const parsed = verifySchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid verification payload" });
            return;
        }
        const result = await verifyAndRecalculateAttendance(parsed.data);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
const testDeviceSchema = z.object({
    ip: deviceIpSchema.default("192.168.1.201"),
    port: devicePortSchema.default(4370),
    commKey: z.number().int().min(0).default(0),
});
biometricRouter.post("/test-device", adminOnly, async (req, res) => {
    const parsed = testDeviceSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        res.status(400).json({
            ok: false,
            connected: false,
            error: "Invalid device IP or port",
            details: parsed.error.flatten(),
        });
        return;
    }
    try {
        const result = await testEsslDeviceConnection(parsed.data.ip, parsed.data.port, parsed.data.commKey);
        res.json({ ok: true, ...result });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : "Unable to reach eSSL device";
        res.json({
            ok: false,
            connected: false,
            host: parsed.data.ip,
            port: parsed.data.port,
            error: message,
            hint: "192.168.1.201 is a local LAN IP. Connect this backend to the VSGRAMENTS Wi-Fi router or run `npm --prefix backend run sync:essl` locally.",
        });
    }
});
const pullDeviceSchema = z.object({
    ip: deviceIpSchema.default("192.168.1.201"),
    port: devicePortSchema.default(4370),
    commKey: z.number().int().min(0).default(0),
    deviceId: z.string().min(1).max(40).default("DEV-001"),
    sinceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    saveToDb: z.boolean().default(true),
});
biometricRouter.post("/pull-device", adminOnly, async (req, res) => {
    const parsed = pullDeviceSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
        res.status(400).json({ error: "Invalid device pull parameters", details: parsed.error.flatten() });
        return;
    }
    try {
        const summary = await syncEsslDeviceToDatabase({
            host: parsed.data.ip,
            port: parsed.data.port,
            commKey: parsed.data.commKey,
            deviceId: parsed.data.deviceId,
            sinceDate: parsed.data.sinceDate,
            saveToDb: parsed.data.saveToDb,
        });
        res.json({ ok: true, summary });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : "Failed to connect to eSSL device";
        res.status(502).json({
            ok: false,
            error: message,
            hint: "192.168.1.201 is a local LAN IP. Run the backend or `npm run sync:essl` on a PC connected to the VSGRAMENTS Wi-Fi router.",
        });
    }
});
