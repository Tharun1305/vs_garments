import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { env } from "./env.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
class DatabaseManager {
    pool = null;
    pgReady = false;
    async init() {
        if (!env.databaseUrl) {
            console.log("[DB] DATABASE_URL not set; running with local file cache fallback.");
            return;
        }
        try {
            this.pool = new Pool({
                connectionString: env.databaseUrl,
                ssl: env.nodeEnv === "production" ? { rejectUnauthorized: false } : undefined,
                connectionTimeoutMillis: 15000,
                idleTimeoutMillis: 30000,
                max: 5,
            });
            await this.pool.query("SELECT 1");
            const distSchemaPath = path.resolve(__dirname, "../db/schema.sql");
            const srcSchemaPath = path.resolve(__dirname, "../../src/db/schema.sql");
            const schemaPath = fs.existsSync(distSchemaPath) ? distSchemaPath : srcSchemaPath;
            const schemaSql = fs.readFileSync(schemaPath, "utf-8");
            await this.pool.query("BEGIN");
            try {
                await this.pool.query(schemaSql);
                await this.pool.query("COMMIT");
            }
            catch (schemaErr) {
                await this.pool.query("ROLLBACK").catch(() => undefined);
                throw schemaErr;
            }
            this.pgReady = true;
            console.log("[DB] PostgreSQL connected and HRMS schema ready.");
        }
        catch (err) {
            this.pgReady = false;
            if (this.pool) {
                await this.pool.end().catch(() => undefined);
                this.pool = null;
            }
            const msg = err instanceof Error ? err.message : "Connection failed";
            console.warn(`[DB] PostgreSQL unavailable (${msg}). Using local file fallback (backend/.cache).`);
        }
    }
    isPostgresReady() {
        return this.pgReady && this.pool !== null;
    }
    getPool() {
        return this.pgReady ? this.pool : null;
    }
    getBackendType() {
        return this.isPostgresReady() ? "postgresql" : "local-file-fallback";
    }
    async close() {
        if (this.pool) {
            await this.pool.end().catch(() => undefined);
            this.pool = null;
            this.pgReady = false;
        }
    }
}
export const db = new DatabaseManager();
