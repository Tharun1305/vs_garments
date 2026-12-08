import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import { env } from "./env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

class DatabaseManager {
  private pool: Pool | null = null;
  private pgReady = false;

  async init(): Promise<void> {
    if (!env.databaseUrl) {
      console.log(
        "[DB] DATABASE_URL not set; running with local file cache fallback."
      );
      return;
    }

    try {
      this.pool = new Pool({
        connectionString: env.databaseUrl,
        connectionTimeoutMillis: 2500,
        idleTimeoutMillis: 30000,
        max: 10,
      });

      await this.pool.query("SELECT 1");
      const schemaPath = path.resolve(__dirname, "../db/schema.sql");
      const schemaSql = fs.readFileSync(schemaPath, "utf-8");
      await this.pool.query(schemaSql);

      this.pgReady = true;
      console.log("[DB] PostgreSQL connected and AI schema ready.");
    } catch (err) {
      this.pgReady = false;
      if (this.pool) {
        await this.pool.end().catch(() => undefined);
        this.pool = null;
      }
      const msg = err instanceof Error ? err.message : "Connection failed";
      console.warn(
        `[DB] PostgreSQL unavailable (${msg}). Using local file fallback (backend/.cache).`
      );
    }
  }

  isPostgresReady(): boolean {
    return this.pgReady && this.pool !== null;
  }

  getPool(): Pool | null {
    return this.pgReady ? this.pool : null;
  }

  getBackendType(): "postgresql" | "local-file-fallback" {
    return this.isPostgresReady() ? "postgresql" : "local-file-fallback";
  }

  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end().catch(() => undefined);
      this.pool = null;
      this.pgReady = false;
    }
  }
}

export const db = new DatabaseManager();
