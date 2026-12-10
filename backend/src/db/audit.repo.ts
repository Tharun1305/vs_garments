import { db } from "../config/database.js";

export interface AuditLogInput {
  actor?: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
}

export async function logAudit(input: AuditLogInput): Promise<void> {
  const pool = db.getPool();
  if (!pool) return;
  try {
    await pool.query(
      `INSERT INTO audit_logs (actor, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [
        input.actor || "admin",
        input.action,
        input.entityType,
        input.entityId,
        JSON.stringify(input.details || {}),
      ]
    );
  } catch (err) {
    console.warn("[AuditLog] Failed to write audit log:", err);
  }
}

export async function listAuditLogs(limit = 50) {
  const pool = db.getPool();
  if (!pool) return [];
  const res = await pool.query(
    `SELECT id, actor, action, entity_type AS "entityType", entity_id AS "entityId", details, created_at AS "createdAt"
     FROM audit_logs
     ORDER BY created_at DESC
     LIMIT $1`,
    [Math.min(200, Math.max(1, limit))]
  );
  return res.rows;
}
