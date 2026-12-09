import os from "node:os";
import { Router } from "express";
import { z } from "zod";
import { db } from "../config/database.js";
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
    mode: "shift-based",
    rules: DEFAULT_SHIFT_WAGE_RULES,
    examples: [
      { checkIn: "08:45", checkOut: "17:30", dailyWage: 420 },
      { checkIn: "08:30", checkOut: "18:00", dailyWage: 420 },
      { checkIn: "17:30", checkOut: "20:30", dailyWage: 130 },
      { checkIn: "17:30", checkOut: "21:00", dailyWage: 130 },
      { checkIn: "08:45", checkOut: "20:30", dailyWage: 550 },
      { checkIn: "09:00", checkOut: "20:30", dailyWage: 550 },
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
      persistedToPostgres,
      records: calculated,
    });
  } catch (err) {
    next(err);
  }
});
