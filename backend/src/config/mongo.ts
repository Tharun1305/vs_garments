import { MongoClient, type Collection, type Db, type Document } from "mongodb";
import { env } from "./env.js";

class MongoManager {
  private client: MongoClient | null = null;
  private database: Db | null = null;
  private ready = false;

  async init(): Promise<void> {
    if (!env.mongodbUri) {
      console.log(
        "[MongoDB] MONGODB_URI not set; running with local file fallback."
      );
      return;
    }

    try {
      this.client = new MongoClient(env.mongodbUri, {
        serverSelectionTimeoutMS: 2500,
        connectTimeoutMS: 2500,
      });
      await this.client.connect();
      this.database = this.client.db();
      await this.database.command({ ping: 1 });

      // Ensure unique indexes to prevent duplicate biometric punches & daily salary rows
      await this.database
        .collection("biometric_punch_logs")
        .createIndex(
          { deviceId: 1, employeeId: 1, punchTime: 1 },
          { unique: true }
        );
      await this.database
        .collection("attendance_records")
        .createIndex({ employeeId: 1, date: 1 }, { unique: true });
      await this.database
        .collection("weekly_salary_reports")
        .createIndex({ weekStart: 1 }, { unique: true });

      this.ready = true;
      console.log(`[MongoDB] Connected (${this.database.databaseName}).`);
    } catch (err) {
      this.ready = false;
      if (this.client) {
        await this.client.close().catch(() => undefined);
        this.client = null;
        this.database = null;
      }
      const msg = err instanceof Error ? err.message : "Connection failed";
      console.warn(
        `[MongoDB] Unavailable (${msg}). Using local JSON fallback (backend/.cache).`
      );
    }
  }

  isReady(): boolean {
    return this.ready && this.database !== null;
  }

  getDb(): Db | null {
    return this.ready ? this.database : null;
  }

  getCollection<T extends Document = Document>(
    name: string
  ): Collection<T> | null {
    return this.ready && this.database ? this.database.collection<T>(name) : null;
  }

  getBackendType(): "mongodb" | "local-file-fallback" {
    return this.isReady() ? "mongodb" : "local-file-fallback";
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.close().catch(() => undefined);
      this.client = null;
      this.database = null;
      this.ready = false;
    }
  }
}

export const mongo = new MongoManager();
