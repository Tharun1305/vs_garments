import "../config/env.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "../config/database.js";
import { saveAgentState } from "../services/esslAgentLogic.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_FILE = path.resolve(__dirname, "../../.cache/essl-agent-state.json");
// Dependency-safe child-before-parent deletion order
export const RESET_DELETE_ORDER = [
    "biometric_punch_logs",
    "attendance_wages",
    "weekly_salary_reports",
    "biometric_device_users",
    "leave_requests",
    "payroll_records",
    "payroll_runs",
    "employees",
    "audit_logs",
];
async function main() {
    if (!process.argv.includes("--confirm-fresh-reset")) {
        console.error("Refusing to run destructive reset without --confirm-fresh-reset flag.");
        process.exit(1);
    }
    await db.init();
    const pool = db.getPool();
    if (!pool) {
        throw new Error("PostgreSQL connection required for fresh reset");
    }
    const client = await pool.connect();
    const deletedCounts = {};
    try {
        await client.query("BEGIN");
        for (const table of RESET_DELETE_ORDER) {
            const res = await client.query(`DELETE FROM "${table}"`);
            deletedCounts[table] = res.rowCount || 0;
        }
        await client.query(`UPDATE biometric_devices SET total_punch_records = 0, last_sync = NULL, updated_at = NOW()`);
        await client.query("COMMIT");
    }
    catch (err) {
        await client.query("ROLLBACK");
        throw err;
    }
    finally {
        client.release();
    }
    // Clear local agent pending queue & old checkpoints (no archive requested)
    if (fs.existsSync(STATE_FILE)) {
        saveAgentState(STATE_FILE, {
            lastSyncedTimestamp: null,
            cutoffTimestamp: null,
            cutoffIstAt: null,
            recentSyncedKeys: [],
            lastSyncAt: null,
            lastUsersHash: null,
            pendingQueue: [],
        });
    }
    console.log("FRESH_RESET_COMMITTED:", JSON.stringify(deletedCounts));
    await db.close();
}
main().catch((err) => {
    console.error("FRESH_RESET_ERROR:", err instanceof Error ? err.message : err);
    process.exit(1);
});
