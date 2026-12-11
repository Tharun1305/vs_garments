import { db } from "../config/database.js";
import { syncEsslDeviceToDatabase } from "../services/esslDeviceSync.js";
import { fetchAllFromEsslDevice } from "../services/esslTcpClient.js";
function parseArgs() {
    const args = process.argv.slice(2);
    let dryRun = false;
    let viaRender = false;
    let sinceDate;
    for (const a of args) {
        if (a === "--dry-run")
            dryRun = true;
        else if (a === "--via-render")
            viaRender = true;
        else if (a.startsWith("--since="))
            sinceDate = a.slice(8).trim();
        else if (/^\d{4}-\d{2}-\d{2}$/.test(a))
            sinceDate = a;
    }
    return { dryRun, viaRender, sinceDate };
}
async function fetchWithRetry(url, init, retries = 3) {
    let lastErr;
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            const res = await fetch(url, init);
            if (res.status >= 500 && attempt < retries) {
                await new Promise((r) => setTimeout(r, 1000 * attempt));
                continue;
            }
            return res;
        }
        catch (err) {
            lastErr = err;
            if (attempt < retries) {
                await new Promise((r) => setTimeout(r, 1500 * attempt));
            }
        }
    }
    throw lastErr instanceof Error ? lastErr : new Error("Network request failed");
}
async function syncViaRenderHttps(host, port, commKey, sinceDate, dryRun = false) {
    const renderBase = (process.env.RENDER_BACKEND_URL || "https://vs-garments-backend.onrender.com").replace(/\/+$/, "");
    const username = (process.env.ESSL_SYNC_USERNAME || process.env.ADMIN_USERNAME || "").trim();
    const password = (process.env.ESSL_SYNC_PASSWORD || process.env.ADMIN_PASSWORD || "").trim();
    if (!username || !password) {
        throw new Error("Missing ESSL_SYNC_USERNAME / ESSL_SYNC_PASSWORD (or ADMIN_USERNAME / ADMIN_PASSWORD) in environment.");
    }
    console.log(`Pulling logs from local eSSL ${host}:${port}...`);
    const { info, users, attendances } = await fetchAllFromEsslDevice(host, port, commKey);
    const filtered = sinceDate
        ? attendances.filter((a) => a.workDate >= sinceDate)
        : attendances;
    console.log(`Fetched ${users.length} users, ${filtered.length} logs (SN: ${info.serialNumber || "unknown"}, Clock: ${info.deviceTime || "unknown"}).`);
    if (dryRun) {
        console.log("DRY-RUN (--via-render): Skipping Render HTTPS push.");
        return;
    }
    const loginRes = await fetchWithRetry(`${renderBase}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
    });
    if (!loginRes.ok) {
        throw new Error(`Render auth failed (${loginRes.status})`);
    }
    const { token } = (await loginRes.json());
    const CHUNK = 2000;
    let totalImported = 0;
    for (let i = 0; i < filtered.length; i += CHUNK) {
        const slice = filtered.slice(i, i + CHUNK);
        const rawText = slice
            .map((l) => `${l.deviceUserId},${l.workDate} ${l.time}:00`)
            .join("\n");
        const pushRes = await fetchWithRetry(`${renderBase}/api/biometric/import-logs`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                rawText,
                deviceId: info.serialNumber || "ESSL-VSG-01",
            }),
        });
        if (!pushRes.ok) {
            throw new Error(`Render import-logs failed (${pushRes.status})`);
        }
        const body = (await pushRes.json());
        totalImported += body.importedPunches || 0;
        console.log(`Pushed batch ${Math.floor(i / CHUNK) + 1}: ${slice.length} punches`);
    }
    console.log(`Render HTTPS sync complete. Total punches processed: ${totalImported}`);
}
async function main() {
    const { dryRun, viaRender, sinceDate } = parseArgs();
    const host = process.env.ESSL_DEVICE_IP || "192.168.1.201";
    const port = Number(process.env.ESSL_DEVICE_PORT || 4370);
    const commKey = Number(process.env.ESSL_COMM_KEY || 0);
    if (viaRender) {
        await syncViaRenderHttps(host, port, commKey, sinceDate, dryRun);
        return;
    }
    await db.init();
    if (!db.isPostgresReady()) {
        throw new Error("PostgreSQL connection is not ready. Verify DATABASE_URL in backend/.env.");
    }
    console.log(`Connecting to eSSL device at ${host}:${port} (dryRun=${dryRun}${sinceDate ? `, since=${sinceDate}` : ""})...`);
    const summary = await syncEsslDeviceToDatabase({
        host,
        port,
        commKey,
        sinceDate,
        saveToDb: !dryRun,
    });
    console.log(`\n=== eSSL ${dryRun ? "Dry-Run" : "Sync"} Complete ===`);
    console.log(JSON.stringify(summary, null, 2));
    await db.close();
}
main().catch(async (err) => {
    console.error("eSSL Sync failed:", err);
    await db.close();
    process.exit(1);
});
