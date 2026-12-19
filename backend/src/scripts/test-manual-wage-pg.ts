import assert from "node:assert/strict";
import "../config/env.js";
import { db } from "../config/database.js";
import { upsertAttendanceWagesFromPunches } from "../services/esslSyncService.js";

async function main() {
  await db.init();
  const pool = db.getPool()!;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const beforeAudits = await client.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM audit_logs WHERE action = 'MANUAL_WAGE_CORRECTION' AND entity_id = $1`,
      ["ATT-2026-12-18-VSG104"]
    );
    const beforeAuditCount = beforeAudits.rows[0].cnt;

    // 1. Auto-calculate initial punch for VSG104 on 2026-12-18
    await upsertAttendanceWagesFromPunches(client, [
      { employeeId: "VSG104", workDate: "2026-12-18", time: "16:22", punchType: "IN" },
    ]);

    // 2. First manual correction -> 350, preserving auto_calculated_wage
    await client.query(
      `UPDATE attendance_wages
       SET auto_calculated_wage = COALESCE(auto_calculated_wage, daily_wage),
           approved_wage = 350,
           daily_wage = 350,
           corrected_by_admin = TRUE,
           correction_reason = $1,
           corrected_by = $2,
           corrected_at = NOW()
       WHERE employee_id = $3 AND work_date = $4::date`,
      ["First manual approval", "admin", "VSG104", "2026-12-18"]
    );
    await client.query(
      `INSERT INTO audit_logs (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'MANUAL_WAGE_CORRECTION', 'attendance', $2, $3::jsonb)`,
      ["admin", "ATT-2026-12-18-VSG104", JSON.stringify({ newPayableWage: 350 })]
    );

    // 3. Subsequent automatic eSSL sync / recalculation must NOT overwrite 350
    await upsertAttendanceWagesFromPunches(client, [
      { employeeId: "VSG104", workDate: "2026-12-18", time: "16:22", punchType: "IN" },
      { employeeId: "VSG104", workDate: "2026-12-18", time: "20:35", punchType: "OUT" },
    ]);

    const afterSync = await client.query<{
      daily_wage: number;
      approved_wage: number;
      auto_calculated_wage: number;
      corrected_by_admin: boolean;
      check_in: string;
      check_out: string;
      missing_punch: boolean;
    }>(
      `SELECT daily_wage::int, approved_wage::int, auto_calculated_wage::int, corrected_by_admin, check_in, check_out, missing_punch
       FROM attendance_wages
       WHERE employee_id = $1 AND work_date = $2::date`,
      ["VSG104", "2026-12-18"]
    );
    assert.equal(afterSync.rows[0].daily_wage, 350);
    assert.equal(afterSync.rows[0].approved_wage, 350);
    assert.equal(afterSync.rows[0].auto_calculated_wage, 0);
    assert.equal(afterSync.rows[0].corrected_by_admin, true);
    assert.equal(afterSync.rows[0].check_in, "16:22");
    assert.equal(afterSync.rows[0].check_out, "20:35");
    assert.equal(afterSync.rows[0].missing_punch, false);

    // 4. Second manual correction -> 400, preserves auto_calculated_wage=0 & appends 2nd audit entry
    await client.query(
      `UPDATE attendance_wages
       SET auto_calculated_wage = COALESCE(auto_calculated_wage, daily_wage),
           approved_wage = 400,
           daily_wage = 400,
           corrected_by_admin = TRUE,
           correction_reason = $1,
           corrected_by = $2,
           corrected_at = NOW()
       WHERE employee_id = $3 AND work_date = $4::date`,
      ["Second manual adjustment", "admin", "VSG104", "2026-12-18"]
    );
    await client.query(
      `INSERT INTO audit_logs (actor, action, entity_type, entity_id, details)
       VALUES ($1, 'MANUAL_WAGE_CORRECTION', 'attendance', $2, $3::jsonb)`,
      ["admin", "ATT-2026-12-18-VSG104", JSON.stringify({ newPayableWage: 400 })]
    );

    const afterSecond = await client.query<{
      daily_wage: number;
      approved_wage: number;
      auto_calculated_wage: number;
    }>(
      `SELECT daily_wage::int, approved_wage::int, auto_calculated_wage::int
       FROM attendance_wages
       WHERE employee_id = $1 AND work_date = $2::date`,
      ["VSG104", "2026-12-18"]
    );
    assert.equal(afterSecond.rows[0].daily_wage, 400);
    assert.equal(afterSecond.rows[0].approved_wage, 400);
    assert.equal(afterSecond.rows[0].auto_calculated_wage, 0);

    const audits = await client.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM audit_logs WHERE action = 'MANUAL_WAGE_CORRECTION' AND entity_id = $1`,
      ["ATT-2026-12-18-VSG104"]
    );
    assert.equal(audits.rows[0].cnt - beforeAuditCount, 2);

    const payrolls = await client.query<{ cnt: number }>(
      `SELECT count(*)::int AS cnt FROM payroll_records`
    );
    assert.equal(payrolls.rows[0].cnt, 0);

    await client.query("ROLLBACK");
    console.log("ALL POSTGRES MANUAL CORRECTION & AUDIT TESTS PASSED (11/11 assertions, rolled back cleanly)");
  } finally {
    client.release();
    await db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
