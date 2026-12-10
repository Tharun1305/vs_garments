import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "../config/database.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface SeedSnapshot {
  employees: Array<{
    id: string;
    rNo?: number;
    fullName: string;
    fullNameTa?: string;
    phone: string;
    address: string;
    joiningDate: string;
    biometricId: string;
    monthlySalary: number;
    status: string;
    shift?: string;
    leaveBalance: { casual: number; sick: number; earned: number };
  }>;
  attendance: Array<{
    employeeId: string;
    date: string;
    checkIn: string;
    checkOut: string;
    workingHours: number;
    overtimeHours: number;
    status: string;
    source: string;
    isLate?: boolean;
    lateMinutes?: number;
    notes?: string;
    shift1Completed?: boolean;
    shift2Completed?: boolean;
    shift1Pay?: number;
    shift2Pay?: number;
    dailyWage?: number;
    shiftBreakdown?: string;
    missingPunch?: boolean;
    pendingVerification?: boolean;
    verificationStatus?: string;
    correctedByAdmin?: boolean;
  }>;
  holidays: Array<{
    id: string;
    name: string;
    nameTa: string;
    date: string;
    type: string;
  }>;
  devices: Array<{
    id: string;
    deviceId: string;
    name: string;
    model: string;
    ipAddress: string;
    location: string;
    status: string;
    lastSync: string;
    totalPunchRecords: number;
  }>;
  parties: Array<{
    id: string;
    name: string;
    gstin: string;
    address: string;
    phone: string;
    state: string;
  }>;
  catalogItems: Array<{
    id: string;
    description: string;
    hsnCode: string;
    uom: string;
    defaultRate: number;
    groupName: string;
  }>;
  invoices: Array<Record<string, unknown>>;
  settings: unknown;
}

/**
 * Safe, non-destructive seed migration script for VS GARMENTS HRMS.
 * - Defaults to DRY-RUN mode (zero writes).
 * - Pass `--apply` to insert missing records with ON CONFLICT DO NOTHING.
 * - Never overwrites conflicting rows and never touches MongoDB or browser localStorage.
 */
async function main() {
  const applyMode = process.argv.includes("--apply");
  console.log(
    `[MigrateSeed] Mode: ${applyMode ? "APPLY (ON CONFLICT DO NOTHING)" : "DRY-RUN (read-only)"}`
  );

  const snapshotPath = path.resolve(__dirname, "seed-snapshot.json");
  const snapshot = JSON.parse(
    fs.readFileSync(snapshotPath, "utf-8")
  ) as SeedSnapshot;

  await db.init();
  const pool = db.getPool();
  if (!pool) {
    throw new Error("PostgreSQL connection unavailable. Check DATABASE_URL.");
  }

  const countsBefore = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS c FROM employees`),
    pool.query(`SELECT COUNT(*)::int AS c FROM attendance_wages`),
    pool.query(`SELECT COUNT(*)::int AS c FROM holidays`),
    pool.query(`SELECT COUNT(*)::int AS c FROM biometric_devices`),
    pool.query(`SELECT COUNT(*)::int AS c FROM invoice_parties`),
    pool.query(`SELECT COUNT(*)::int AS c FROM invoice_catalog_items`),
    pool.query(`SELECT COUNT(*)::int AS c FROM gst_invoices`),
    pool.query(`SELECT COUNT(*)::int AS c FROM company_settings`),
  ]);

  console.log("[MigrateSeed] Existing PostgreSQL counts before migration:");
  console.log({
    employees: countsBefore[0].rows[0].c,
    attendance_wages: countsBefore[1].rows[0].c,
    holidays: countsBefore[2].rows[0].c,
    biometric_devices: countsBefore[3].rows[0].c,
    invoice_parties: countsBefore[4].rows[0].c,
    invoice_catalog_items: countsBefore[5].rows[0].c,
    gst_invoices: countsBefore[6].rows[0].c,
    company_settings: countsBefore[7].rows[0].c,
  });

  console.log("[MigrateSeed] Seed dataset sizes prepared:");
  console.log({
    employees: snapshot.employees.length,
    attendance_wages: snapshot.attendance.length,
    holidays: snapshot.holidays.length,
    biometric_devices: snapshot.devices.length,
    invoice_parties: snapshot.parties.length,
    invoice_catalog_items: snapshot.catalogItems.length,
    gst_invoices: snapshot.invoices.length,
    company_settings: 1,
  });

  if (!applyMode) {
    console.log(
      "[MigrateSeed] Dry-run complete. Re-run with `--apply` to insert missing records safely."
    );
    await db.close();
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    for (const emp of snapshot.employees) {
      await client.query(
        `INSERT INTO employees (
          id, r_no, full_name, full_name_ta, phone, address,
          joining_date, biometric_id, monthly_salary, status, shift,
          casual_leave_balance, sick_leave_balance, earned_leave_balance
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        ON CONFLICT (id) DO NOTHING`,
        [
          emp.id,
          emp.rNo ?? null,
          emp.fullName,
          emp.fullNameTa ?? null,
          emp.phone,
          emp.address,
          emp.joiningDate,
          emp.biometricId,
          emp.monthlySalary,
          emp.status,
          emp.shift ?? null,
          emp.leaveBalance.casual,
          emp.leaveBalance.sick,
          emp.leaveBalance.earned,
        ]
      );
    }

    for (const att of snapshot.attendance) {
      await client.query(
        `INSERT INTO attendance_wages (
          employee_id, work_date, check_in, check_out, working_hours, overtime_hours,
          status, source, is_late, late_minutes, notes,
          shift1_completed, shift2_completed, shift1_pay, shift2_pay, daily_wage,
          shift_breakdown, missing_punch, pending_verification, verification_status,
          corrected_by_admin
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
        ON CONFLICT (employee_id, work_date) DO NOTHING`,
        [
          att.employeeId,
          att.date,
          att.checkIn,
          att.checkOut,
          att.workingHours,
          att.overtimeHours,
          att.status,
          att.source,
          Boolean(att.isLate),
          att.lateMinutes ?? 0,
          att.notes ?? "",
          Boolean(att.shift1Completed),
          Boolean(att.shift2Completed),
          att.shift1Pay ?? 0,
          att.shift2Pay ?? 0,
          att.dailyWage ?? 0,
          att.shiftBreakdown ?? "None",
          Boolean(att.missingPunch),
          Boolean(att.pendingVerification),
          att.verificationStatus ?? "Verified",
          Boolean(att.correctedByAdmin),
        ]
      );
    }

    for (const hol of snapshot.holidays) {
      await client.query(
        `INSERT INTO holidays (id, name, name_ta, holiday_date, type)
         VALUES ($1,$2,$3,$4,$5) ON CONFLICT (holiday_date) DO NOTHING`,
        [hol.id, hol.name, hol.nameTa, hol.date, hol.type]
      );
    }

    for (const dev of snapshot.devices) {
      await client.query(
        `INSERT INTO biometric_devices (
          id, device_id, name, model, ip_address, location, status, last_sync, total_punch_records
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING`,
        [
          dev.id,
          dev.deviceId,
          dev.name,
          dev.model,
          dev.ipAddress,
          dev.location,
          dev.status,
          dev.lastSync,
          dev.totalPunchRecords,
        ]
      );
    }

    for (const party of snapshot.parties) {
      await client.query(
        `INSERT INTO invoice_parties (id, name, gstin, address, phone, state)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [party.id, party.name, party.gstin, party.address, party.phone, party.state]
      );
    }

    for (const item of snapshot.catalogItems) {
      await client.query(
        `INSERT INTO invoice_catalog_items (id, description, hsn_code, uom, default_rate, group_name)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [item.id, item.description, item.hsnCode, item.uom, item.defaultRate, item.groupName]
      );
    }

    for (const inv of snapshot.invoices) {
      await client.query(
        `INSERT INTO gst_invoices (
          id, invoice_kind, invoice_no, invoice_date, invoice_time,
          party_id, party_name, delivery_to_id, delivery_to_name,
          order_no, no_of_carton, header_hsn_code, vehicle_no, eway_no,
          transport_name, group_name, total_qty, total_rolls, total_amount,
          gst_amount, other_charges_sign, other_charges, tcs_percent, tcs_amount,
          round_off, net_amount, notes, status, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30)
        ON CONFLICT (id) DO NOTHING`,
        [
          inv.id,
          inv.invoiceKind,
          inv.invoiceNo,
          inv.invoiceDate,
          inv.invoiceTime,
          inv.partyId || null,
          inv.partyName,
          inv.deliveryToId || null,
          inv.deliveryToName,
          inv.orderNo,
          inv.noOfCarton,
          inv.headerHsnCode,
          inv.vehicleNo,
          inv.ewayNo,
          inv.transportName,
          inv.groupName,
          inv.totalQty,
          inv.totalRolls,
          inv.totalAmount,
          inv.gstAmount,
          inv.otherChargesSign,
          inv.otherCharges,
          inv.tcsPercent,
          inv.tcsAmount,
          inv.roundOff,
          inv.netAmount,
          inv.notes || "",
          inv.status,
          inv.createdAt,
          inv.updatedAt,
        ]
      );

      const items = Array.isArray(inv.items)
        ? (inv.items as Array<Record<string, unknown>>)
        : [];
      for (const item of items) {
        await client.query(
          `INSERT INTO gst_invoice_items (id, invoice_id, description, hsn_code, qty, uom, rate, amount)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
          [
            String(item.id),
            String(inv.id),
            String(item.description || ""),
            String(item.hsnCode || ""),
            Number(item.qty || 0),
            String(item.uom || "PCS"),
            Number(item.rate || 0),
            Number(item.amount || 0),
          ]
        );
      }

      const taxes = Array.isArray(inv.taxes)
        ? (inv.taxes as Array<Record<string, unknown>>)
        : [];
      for (const tax of taxes) {
        await client.query(
          `INSERT INTO gst_invoice_taxes (id, invoice_id, tax_name, tax_percent, value)
           VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
          [
            String(tax.id),
            String(inv.id),
            String(tax.taxName || ""),
            Number(tax.taxPercent || 0),
            Number(tax.value || 0),
          ]
        );
      }
    }

    await client.query(
      `INSERT INTO company_settings (id, settings_json)
       VALUES ('default', $1::jsonb) ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(snapshot.settings)]
    );

    await client.query("COMMIT");
    console.log("[MigrateSeed] Applied non-destructive seed migration successfully.");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
    await db.close();
  }
}

main().catch((err) => {
  console.error("[MigrateSeed] Error:", err);
  process.exit(1);
});
