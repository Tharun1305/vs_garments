import "../config/env.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "../config/database.js";
import { fetchAllFromEsslDevice } from "../services/esslTcpClient.js";
import { computeUsersSnapshotHash, saveAgentState, } from "../services/esslAgentLogic.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_FILE = path.resolve(__dirname, "../../.cache/essl-agent-state.json");
async function main() {
    const host = process.env.ESSL_DEVICE_IP || "192.168.1.201";
    const port = Number(process.env.ESSL_DEVICE_PORT || 4370);
    const commKey = Number(process.env.ESSL_COMM_KEY || 0);
    const renderBase = (process.env.RENDER_BACKEND_URL || "https://vs-garments-backend.onrender.com").replace(/\/+$/, "");
    const dev = await fetchAllFromEsslDevice(host, port, commKey);
    if (dev.info.serialNumber !== "TDBD241501504") {
        throw new Error(`Unexpected device serial: ${dev.info.serialNumber}`);
    }
    const now = new Date();
    const istParts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
    })
        .format(now)
        .replace(", ", " ");
    const cutoffIstAt = `${istParts.replace(" ", "T")}+05:30`;
    const devTs = dev.info.deviceTime ? `${dev.info.deviceTime}:59` : istParts;
    const cutoffTimestamp = devTs > istParts ? devTs : istParts;
    const agentRes = await fetch(`${renderBase}/api/auth/agent-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            username: (process.env.ESSL_AGENT_USERNAME || "essl-sync-agent").trim(),
            password: (process.env.ESSL_AGENT_PASSWORD || "").trim(),
        }),
    });
    if (!agentRes.ok)
        throw new Error(`agent-login failed: ${agentRes.status}`);
    const { token: agentToken } = (await agentRes.json());
    const syncRes = await fetch(`${renderBase}/api/biometric/sync-users`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${agentToken}`,
        },
        body: JSON.stringify({
            deviceId: dev.info.serialNumber,
            isCompleteSnapshot: true,
            users: dev.users,
        }),
    });
    const syncJson = await syncRes.json();
    console.log("sync_users:", syncRes.status, JSON.stringify(syncJson));
    saveAgentState(STATE_FILE, {
        lastSyncedTimestamp: cutoffTimestamp,
        cutoffTimestamp,
        cutoffIstAt,
        recentSyncedKeys: [],
        lastSyncAt: now.toISOString(),
        lastUsersHash: computeUsersSnapshotHash(dev.users),
        pendingQueue: [],
    });
    console.log("cutoff_saved:", JSON.stringify({ cutoffTimestamp, cutoffIstAt, users: dev.users.length, pendingQueue: 0 }));
    await db.init();
    const pool = db.getPool();
    const checkTables = [
        "biometric_device_users",
        "biometric_punch_logs",
        "attendance_wages",
        "weekly_salary_reports",
        "employees",
        "audit_logs",
        "biometric_devices",
        "company_settings",
        "holidays",
        "gst_invoices",
    ];
    const counts = {};
    for (const t of checkTables) {
        const r = await pool.query(`SELECT count(*)::int AS cnt FROM "${t}"`);
        counts[t] = r.rows[0].cnt;
    }
    console.log("post_reset_counts:", JSON.stringify(counts));
    await db.close();
}
main().catch((err) => {
    console.error("INIT_CUTOFF_ERR:", err instanceof Error ? err.message : err);
    process.exit(1);
});
