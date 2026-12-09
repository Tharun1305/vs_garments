import os from "node:os";
import { Router } from "express";
import { z } from "zod";
import { db } from "../config/database.js";
import {
  getBiometricStoreStatus,
  getWeeklyReportsFromStore,
  parseEsslRawText,
  processAndStoreEsslPunches,
  syncStateToStore,
  verifyAndRecalculateAttendance,
} from "../services/esslSyncService.js";
import {
  DEFAULT_SHIFT_WAGE_RULES,
  calculateDailyWagesFromPunches,
} from "../services/wageCalculator.js";

export const biometricRouter = Router();

function getActiveLanInterface(): {
  hostIp: string;
  netmask: string;
  suggestedRouterIp: string;
  interfaceName: string;
} | null {
  const interfaces = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === "IPv4" && !addr.internal) {
        const parts = addr.address.split(".");
        const suggestedRouterIp =
          parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.1` : "192.168.1.1";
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

biometricRouter.get("/network-info", (_req, res) => {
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

biometricRouter.get("/status", async (_req, res, next) => {
  try {
    const status = await getBiometricStoreStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
});

const calculateWagesSchema = z.object({
  punches: z
    .array(
      z.object({
        employeeId: z.string().min(1).max(30),
        workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      })
    )
    .max(5000),
});

biometricRouter.get("/wage-rules", (_req, res) => {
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

biometricRouter.post("/calculate-wages", async (req, res, next) => {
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
        await pool.query(
          `INSERT INTO attendance_wages (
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
             updated_at = NOW()`,
          [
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
          ]
        );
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
  } catch (err) {
    next(err);
  }
});

/**
 * eSSL ADMS / Push Attendance Endpoint & Raw Export Log Importer
 * Accepts either plain text eSSL ADMS/DAT/CSV lines or JSON { rawText, deviceId }.
 */
biometricRouter.post("/import-logs", async (req, res, next) => {
  try {
    const rawText =
      typeof req.body === "string"
        ? req.body
        : typeof req.body?.rawText === "string"
          ? req.body.rawText
          : "";
    const deviceId =
      typeof req.body?.deviceId === "string" ? req.body.deviceId : "ESSL-VSG-01";

    const punches = parseEsslRawText(rawText);
    if (punches.length === 0) {
      res.status(400).json({
        error:
          "No valid attendance punches found. Expected lines like: VSG001,2026-12-09 08:45:00",
      });
      return;
    }

    const { processed, backend } = await processAndStoreEsslPunches(
      punches,
      deviceId
    );
    res.json({
      importedPunches: punches.length,
      processedDays: processed.length,
      storageBackend: backend,
      records: processed,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * eSSL ADMS iClock Push Receiver (standard GET handshake + POST ATTLOG)
 */
biometricRouter.get("/iclock/cdata", (_req, res) => {
  res.type("text/plain").send("OK");
});

biometricRouter.post("/iclock/cdata", async (req, res, next) => {
  try {
    const rawText = typeof req.body === "string" ? req.body : "";
    const sn =
      typeof req.query.SN === "string" ? req.query.SN : "ESSL-ADMS-01";
    const punches = parseEsslRawText(rawText);
    if (punches.length > 0) {
      await processAndStoreEsslPunches(punches, sn);
    }
    res.type("text/plain").send(`OK: ${punches.length}`);
  } catch (err) {
    next(err);
  }
});

biometricRouter.post("/sync-state", async (req, res, next) => {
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
  } catch (err) {
    next(err);
  }
});

biometricRouter.get("/weekly-reports", async (_req, res, next) => {
  try {
    const data = await getWeeklyReportsFromStore();
    res.json(data);
  } catch (err) {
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

biometricRouter.post("/verify-attendance", async (req, res, next) => {
  try {
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid verification payload" });
      return;
    }
    const result = await verifyAndRecalculateAttendance(parsed.data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
