import { Router } from "express";
import { z } from "zod";
import { listAuditLogs, logAudit } from "../db/audit.repo.js";
import { attendanceRepo, billingRepo, devicesRepo, employeesRepo, leavesRepo, payrollRepo, settingsRepo, } from "../db/hrms.repo.js";
import { requireAuth, requireRole, } from "../middleware/auth.js";
import { calculateShiftWage, getSingleShiftFixedWage, } from "../services/wageCalculator.js";
export const hrmsRouter = Router();
// Protect all HRMS routes with JWT authentication & admin role authorization
hrmsRouter.use(requireAuth, requireRole(["admin"]));
function handlePgError(err, res) {
    const code = err?.code;
    if (code === "23505") {
        res.status(409).json({ error: "Duplicate record already exists" });
        return true;
    }
    if (code === "23503") {
        res.status(409).json({
            error: "Record is referenced by existing attendance, leave, or payroll records",
        });
        return true;
    }
    return false;
}
// ============================================================
// BOOTSTRAP, DASHBOARD SUMMARY, REPORTS, AUDIT LOGS
// ============================================================
hrmsRouter.get("/hrms/bootstrap", async (_req, res, next) => {
    try {
        const employees = await employeesRepo.listBiometricRoster();
        const attendance = await attendanceRepo.list();
        const holidays = await attendanceRepo.listHolidays();
        const weeklyReports = await attendanceRepo.listWeeklyReports();
        const leaves = await leavesRepo.list();
        const payrollRuns = await payrollRepo.listRuns();
        const parties = await billingRepo.listParties();
        const catalogItems = await billingRepo.listCatalogItems();
        const invoices = await billingRepo.listInvoices();
        const payments = await billingRepo.listPayments();
        const devices = await devicesRepo.listDevices();
        const punchLogs = await devicesRepo.listPunchLogs(300);
        const settings = await settingsRepo.get();
        res.json({
            employees,
            attendance,
            holidays,
            weeklyReports,
            leaves,
            payrollRuns,
            parties,
            catalogItems,
            invoices,
            payments,
            devices,
            punchLogs,
            settings,
        });
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.get("/dashboard/summary", async (req, res, next) => {
    try {
        const today = typeof req.query.date === "string"
            ? req.query.date
            : new Date().toISOString().slice(0, 10);
        const employees = await employeesRepo.listBiometricRoster();
        const todayAtt = await attendanceRepo.list({ date: today });
        const devices = await devicesRepo.listDevices();
        const leaves = await leavesRepo.list();
        const invoices = await billingRepo.listInvoices();
        const activeEmployees = employees.filter((e) => e.status === "Active");
        const presentToday = todayAtt.filter((a) => a.status === "Present" || a.status === "Half Day").length;
        const absentToday = todayAtt.filter((a) => a.status === "Absent").length;
        const pendingLeaves = leaves.filter((l) => l.status === "Pending").length;
        const connectedDevices = devices.filter((d) => d.status === "Connected").length;
        const pendingInvoices = invoices.filter((i) => i.status === "Pending" || i.status === "Partial").length;
        res.json({
            date: today,
            totalEmployees: activeEmployees.length,
            presentToday,
            absentToday,
            pendingLeaves,
            connectedDevices,
            totalDevices: devices.length,
            pendingInvoices,
        });
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.get("/reports/summary", async (_req, res, next) => {
    try {
        const employees = await employeesRepo.listBiometricRoster();
        const attendance = await attendanceRepo.list();
        const payrollRuns = await payrollRepo.listRuns();
        const weeklyReports = await attendanceRepo.listWeeklyReports();
        const invoices = await billingRepo.listInvoices();
        res.json({
            employeeCount: employees.length,
            attendanceCount: attendance.length,
            payrollRunsCount: payrollRuns.length,
            weeklyReportsCount: weeklyReports.length,
            invoiceCount: invoices.length,
        });
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.get("/audit-logs", async (req, res, next) => {
    try {
        const limit = Number(req.query.limit || 50);
        const logs = await listAuditLogs(limit);
        res.json(logs);
    }
    catch (err) {
        next(err);
    }
});
// ============================================================
// EMPLOYEES
// ============================================================
const employeeSchema = z.object({
    id: z.string().min(1).max(30),
    rNo: z.number().int().positive().optional(),
    fullName: z.string().min(1).max(120),
    fullNameTa: z.string().max(120).optional(),
    photo: z.string().optional(),
    phone: z.string().min(5).max(25),
    address: z.string().max(500).default(""),
    department: z.string().max(80).default("Stitching"),
    designation: z.string().max(80).default("Tailor / Sewing Operator"),
    joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    biometricId: z.string().min(1).max(30),
    monthlySalary: z.number().min(0),
    status: z.enum(["Active", "Inactive"]).default("Active"),
    shift: z.string().optional(),
    leaveBalance: z
        .object({
        casual: z.number().min(0),
        sick: z.number().min(0),
        earned: z.number().min(0),
    })
        .default({ casual: 8, sick: 6, earned: 10 }),
});
hrmsRouter.get("/employees", async (_req, res, next) => {
    try {
        res.json(await employeesRepo.listBiometricRoster());
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.get("/employees/:id", async (req, res, next) => {
    try {
        const emp = await employeesRepo.getById(String(req.params.id));
        if (!emp) {
            res.status(404).json({ error: "Employee not found" });
            return;
        }
        res.json(emp);
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/employees", async (req, res, next) => {
    try {
        const parsed = employeeSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid employee payload", details: parsed.error.flatten() });
            return;
        }
        const created = await employeesRepo.create(parsed.data);
        await logAudit({
            actor: req.user?.username,
            action: "CREATE",
            entityType: "employee",
            entityId: created.id,
            details: { fullName: created.fullName },
        });
        res.status(201).json(created);
    }
    catch (err) {
        if (handlePgError(err, res))
            return;
        next(err);
    }
});
const salarySettingsSchema = z.object({
    attendanceOnly: z.boolean().optional(),
    shiftAssignment: z.enum(["SHIFT_1", "SHIFT_2", "BOTH"]).nullable(),
    shift1Salary: z.number().finite().min(0).nullable(),
    shift2Salary: z.number().finite().min(0).nullable(),
    fullShiftSalary: z.number().finite().min(0).nullable().optional(),
    halfShiftSalary: z.number().finite().min(0).nullable().optional(),
    salaryEffectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
hrmsRouter.patch("/employees/:id/salary", async (req, res, next) => {
    try {
        const parsed = salarySettingsSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid salary configuration", details: parsed.error.flatten() });
            return;
        }
        const { attendanceOnly, shiftAssignment, shift1Salary, shift2Salary, fullShiftSalary, halfShiftSalary, salaryEffectiveDate, } = parsed.data;
        const isFullHalfMode = fullShiftSalary !== undefined &&
            halfShiftSalary !== undefined &&
            fullShiftSalary !== null &&
            halfShiftSalary !== null;
        if (!attendanceOnly && !isFullHalfMode) {
            if (!shiftAssignment ||
                (shiftAssignment === "SHIFT_1" && shift1Salary === null) ||
                (shiftAssignment === "SHIFT_2" && shift2Salary === null) ||
                (shiftAssignment === "BOTH" && (shift1Salary === null || shift2Salary === null))) {
                res.status(400).json({ error: "Required shift salary amount must be provided for the selected shift assignment" });
                return;
            }
        }
        const actor = req.user?.username || "admin";
        const result = await employeesRepo.updateSalary(String(req.params.id), {
            attendanceOnly: Boolean(attendanceOnly),
            shiftAssignment,
            shift1Salary,
            shift2Salary,
            fullShiftSalary,
            halfShiftSalary,
            salaryEffectiveDate,
        }, actor);
        if (!result) {
            res.status(404).json({ error: "Employee not found" });
            return;
        }
        await logAudit({
            actor,
            action: "UPDATE_SALARY",
            entityType: "employee",
            entityId: result.updated.id,
            details: {
                oldAttendanceOnly: Boolean(result.previous.attendanceOnly),
                newAttendanceOnly: Boolean(result.updated.attendanceOnly),
                oldShiftAssignment: result.previous.shiftAssignment ?? null,
                oldShift1Salary: result.previous.shift1Salary ?? null,
                oldShift2Salary: result.previous.shift2Salary ?? null,
                newShiftAssignment: result.updated.shiftAssignment ?? null,
                newShift1Salary: result.updated.shift1Salary ?? null,
                newShift2Salary: result.updated.shift2Salary ?? null,
                effectiveDate: salaryEffectiveDate,
            },
        });
        res.json(result.updated);
    }
    catch (err) {
        if (handlePgError(err, res))
            return;
        next(err);
    }
});
hrmsRouter.put("/employees/:id", async (req, res, next) => {
    try {
        const parsed = employeeSchema.partial().safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid employee update", details: parsed.error.flatten() });
            return;
        }
        const updated = await employeesRepo.update(String(req.params.id), parsed.data);
        if (!updated) {
            res.status(404).json({ error: "Employee not found" });
            return;
        }
        await logAudit({
            actor: req.user?.username,
            action: "UPDATE",
            entityType: "employee",
            entityId: updated.id,
            details: { fullName: updated.fullName },
        });
        res.json(updated);
    }
    catch (err) {
        if (handlePgError(err, res))
            return;
        next(err);
    }
});
hrmsRouter.delete("/employees/:id", async (req, res, next) => {
    try {
        const id = String(req.params.id);
        const deleted = await employeesRepo.remove(id);
        if (!deleted) {
            res.status(404).json({ error: "Employee not found" });
            return;
        }
        await logAudit({
            actor: req.user?.username,
            action: "DELETE",
            entityType: "employee",
            entityId: id,
        });
        res.json({ ok: true });
    }
    catch (err) {
        if (handlePgError(err, res))
            return;
        next(err);
    }
});
// ============================================================
// ATTENDANCE, HOLIDAYS & WEEKLY REPORTS
// ============================================================
const attendanceSchema = z.object({
    employeeId: z.string().min(1).max(30),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    checkIn: z.string().max(10).default(""),
    checkOut: z.string().max(10).default(""),
    workingHours: z.number().min(0).default(0),
    overtimeHours: z.number().min(0).default(0),
    status: z.enum(["Present", "Absent", "Half Day", "Paid Leave", "Unpaid Leave"]),
    source: z.enum(["Biometric", "Manual"]).default("Manual"),
    isLate: z.boolean().default(false),
    lateMinutes: z.number().int().min(0).default(0),
    notes: z.string().max(500).default(""),
    shift1Completed: z.boolean().default(false),
    shift2Completed: z.boolean().default(false),
    shift1Pay: z.number().int().min(0).default(0),
    shift2Pay: z.number().int().min(0).default(0),
    dailyWage: z.number().int().min(0).default(0),
    shiftBreakdown: z.string().max(40).default("None"),
    missingPunch: z.boolean().default(false),
    pendingVerification: z.boolean().default(false),
    verificationStatus: z.enum(["Verified", "Pending"]).default("Verified"),
    approvedWage: z.number().int().min(0).optional(),
    correctedByAdmin: z.boolean().default(false),
});
function enforceBackendAttendanceWage(item) {
    if (getSingleShiftFixedWage(item.employeeId) === null) {
        return item;
    }
    const wage = calculateShiftWage(item.checkIn, item.checkOut, item.status, undefined, {
        employeeId: item.employeeId,
        verificationStatus: item.verificationStatus,
        approvedWage: item.approvedWage,
    });
    return {
        ...item,
        ...wage,
    };
}
hrmsRouter.get("/attendance", async (req, res, next) => {
    try {
        const date = typeof req.query.date === "string" ? req.query.date : undefined;
        const monthPrefix = typeof req.query.month === "string" ? req.query.month : undefined;
        const employeeId = typeof req.query.employeeId === "string" ? req.query.employeeId : undefined;
        res.json(await attendanceRepo.list({ date, monthPrefix, employeeId }));
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/attendance", async (req, res, next) => {
    try {
        const parsed = attendanceSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid attendance payload", details: parsed.error.flatten() });
            return;
        }
        const saved = await attendanceRepo.upsert(enforceBackendAttendanceWage(parsed.data));
        await logAudit({
            actor: req.user?.username,
            action: "UPSERT",
            entityType: "attendance",
            entityId: saved.id,
            details: { status: saved.status, date: saved.date },
        });
        res.json(saved);
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/attendance/bulk", async (req, res, next) => {
    try {
        const list = z.array(attendanceSchema).max(500).safeParse(req.body?.records);
        if (!list.success) {
            res.status(400).json({ error: "Invalid bulk attendance payload" });
            return;
        }
        const results = [];
        for (const item of list.data) {
            results.push(await attendanceRepo.upsert(enforceBackendAttendanceWage(item)));
        }
        await logAudit({
            actor: req.user?.username,
            action: "BULK_UPSERT",
            entityType: "attendance",
            entityId: `${results.length}-records`,
        });
        res.json({ count: results.length, records: results });
    }
    catch (err) {
        next(err);
    }
});
const manualWageCorrectionSchema = z.object({
    manualWage: z.number().finite().min(0),
    reason: z.string().max(500).optional(),
});
hrmsRouter.patch("/attendance/:employeeId/:workDate/manual-wage", async (req, res, next) => {
    try {
        const parsed = manualWageCorrectionSchema.safeParse(req.body);
        if (!parsed.success || !/^\d{4}-\d{2}-\d{2}$/.test(String(req.params.workDate))) {
            res.status(400).json({ error: "Valid manualWage (>= 0) and workDate (YYYY-MM-DD) required" });
            return;
        }
        const actor = req.user?.username || "admin";
        const result = await attendanceRepo.saveManualWageCorrection(String(req.params.employeeId), String(req.params.workDate), parsed.data, actor);
        if (!result) {
            res.status(404).json({ error: "Attendance record not found" });
            return;
        }
        if ("attendanceOnlyBlocked" in result && result.attendanceOnlyBlocked) {
            res.status(400).json({ error: "Attendance Only — Wage Not Applicable for this employee" });
            return;
        }
        await logAudit({
            actor,
            action: "MANUAL_WAGE_CORRECTION",
            entityType: "attendance",
            entityId: result.updated.id,
            details: {
                employeeId: result.updated.employeeId,
                workDate: result.updated.date,
                autoCalculatedWage: result.updated.autoCalculatedWage ?? 0,
                oldPayableWage: result.previous.dailyWage,
                newPayableWage: result.updated.dailyWage,
                finalizedPayrollLocked: result.finalizedPayrollLocked,
                reason: parsed.data.reason || null,
            },
        });
        res.json({
            ...result.updated,
            finalizedPayrollLocked: result.finalizedPayrollLocked,
        });
    }
    catch (err) {
        if (handlePgError(err, res))
            return;
        next(err);
    }
});
hrmsRouter.get("/attendance/holidays", async (_req, res, next) => {
    try {
        res.json(await attendanceRepo.listHolidays());
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/attendance/holidays", async (req, res, next) => {
    try {
        const schema = z.object({
            id: z.string().min(1),
            name: z.string().min(1),
            nameTa: z.string().min(1),
            date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            type: z.enum(["Public", "Company"]),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid holiday payload" });
            return;
        }
        const saved = await attendanceRepo.upsertHoliday(parsed.data);
        res.json(saved);
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.delete("/attendance/holidays/:id", async (req, res, next) => {
    try {
        const ok = await attendanceRepo.deleteHoliday(String(req.params.id));
        res.json({ ok });
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.get("/attendance/weekly-reports", async (_req, res, next) => {
    try {
        res.json(await attendanceRepo.listWeeklyReports());
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/attendance/weekly-reports", async (req, res, next) => {
    try {
        const schema = z.object({
            weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            weekEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            totalPayable: z.number().min(0),
            totalDayShifts: z.number().min(0),
            totalFullDays: z.number().min(0),
            pendingVerifications: z.number().min(0),
            missingPunches: z.number().min(0),
            employees: z.array(z.unknown()),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid weekly report payload" });
            return;
        }
        await attendanceRepo.upsertWeeklyReport(parsed.data);
        await logAudit({
            actor: req.user?.username,
            action: "UPSERT",
            entityType: "weekly_salary_report",
            entityId: parsed.data.weekStart,
            details: { totalPayable: parsed.data.totalPayable },
        });
        res.json({ ok: true });
    }
    catch (err) {
        next(err);
    }
});
// ============================================================
// LEAVE REQUESTS
// ============================================================
hrmsRouter.get("/leaves", async (_req, res, next) => {
    try {
        res.json(await leavesRepo.list());
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/leaves", async (req, res, next) => {
    try {
        const schema = z.object({
            id: z.string().optional(),
            employeeId: z.string().min(1),
            leaveType: z.string().min(1),
            fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            reason: z.string().min(1),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid leave payload", details: parsed.error.flatten() });
            return;
        }
        const created = await leavesRepo.create(parsed.data);
        await logAudit({
            actor: req.user?.username,
            action: "CREATE",
            entityType: "leave_request",
            entityId: created.id,
            details: { employeeId: created.employeeId, days: created.days },
        });
        res.status(201).json(created);
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/leaves/:id/review", async (req, res, next) => {
    try {
        const schema = z.object({
            decision: z.enum(["Approved", "Rejected"]),
            reviewNote: z.string().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid leave review payload" });
            return;
        }
        const updated = await leavesRepo.review(String(req.params.id), parsed.data.decision, parsed.data.reviewNote);
        if (!updated) {
            res.status(404).json({ error: "Leave request not found" });
            return;
        }
        await logAudit({
            actor: req.user?.username,
            action: parsed.data.decision.toUpperCase(),
            entityType: "leave_request",
            entityId: updated.id,
            details: { employeeId: updated.employeeId, status: updated.status },
        });
        res.json(updated);
    }
    catch (err) {
        next(err);
    }
});
// ============================================================
// PAYROLL RUNS & RECORDS
// ============================================================
hrmsRouter.get("/payroll/runs", async (_req, res, next) => {
    try {
        res.json(await payrollRepo.listRuns());
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/payroll/runs", async (req, res, next) => {
    try {
        const schema = z.object({
            id: z.string().min(1),
            month: z.number().int().min(1).max(12),
            year: z.number().int().min(2000).max(2100),
            generatedAt: z.string().min(1),
            status: z.enum(["Draft", "Approved"]),
            approvedAt: z.string().optional(),
            approvedBy: z.string().optional(),
            totalEmployees: z.number().int().min(0),
            totalNetSalary: z.number().min(0),
            records: z.array(z.record(z.unknown())),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid payroll run payload", details: parsed.error.flatten() });
            return;
        }
        await payrollRepo.saveRun(parsed.data);
        await logAudit({
            actor: req.user?.username,
            action: parsed.data.status === "Approved" ? "APPROVE" : "SAVE_DRAFT",
            entityType: "payroll_run",
            entityId: parsed.data.id,
            details: { totalNetSalary: parsed.data.totalNetSalary },
        });
        res.json({ ok: true, id: parsed.data.id });
    }
    catch (err) {
        next(err);
    }
});
// ============================================================
// CUSTOMERS, BILLING (INVOICES) & PAYMENTS
// ============================================================
hrmsRouter.get("/billing/parties", async (_req, res, next) => {
    try {
        res.json(await billingRepo.listParties());
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/billing/parties", async (req, res, next) => {
    try {
        const schema = z.object({
            id: z.string().min(1),
            name: z.string().min(1),
            gstin: z.string().default(""),
            address: z.string().default(""),
            phone: z.string().default(""),
            state: z.string().default("Tamil Nadu"),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid customer party payload" });
            return;
        }
        const saved = await billingRepo.upsertParty(parsed.data);
        await logAudit({
            actor: req.user?.username,
            action: "UPSERT",
            entityType: "invoice_party",
            entityId: saved.id,
            details: { name: saved.name },
        });
        res.json(saved);
    }
    catch (err) {
        if (handlePgError(err, res))
            return;
        next(err);
    }
});
hrmsRouter.delete("/billing/parties/:id", async (req, res, next) => {
    try {
        res.json({ ok: await billingRepo.deleteParty(String(req.params.id)) });
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.get("/billing/items", async (_req, res, next) => {
    try {
        res.json(await billingRepo.listCatalogItems());
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/billing/items", async (req, res, next) => {
    try {
        const schema = z.object({
            id: z.string().min(1),
            description: z.string().min(1),
            hsnCode: z.string().default(""),
            uom: z.string().default("PCS"),
            defaultRate: z.number().min(0).default(0),
            groupName: z.string().default("GENERAL"),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid catalog item payload" });
            return;
        }
        res.json(await billingRepo.upsertCatalogItem(parsed.data));
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.delete("/billing/items/:id", async (req, res, next) => {
    try {
        res.json({ ok: await billingRepo.deleteCatalogItem(String(req.params.id)) });
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.get("/billing/invoices", async (_req, res, next) => {
    try {
        res.json(await billingRepo.listInvoices());
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/billing/invoices", async (req, res, next) => {
    try {
        const schema = z.object({
            id: z.string().min(1),
            invoiceKind: z.enum(["GST", "CASH"]),
            invoiceNo: z.string().min(1),
            invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        }).passthrough();
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid invoice payload" });
            return;
        }
        await billingRepo.upsertInvoice(parsed.data);
        await logAudit({
            actor: req.user?.username,
            action: "UPSERT",
            entityType: "gst_invoice",
            entityId: parsed.data.id,
            details: { invoiceNo: parsed.data.invoiceNo },
        });
        res.json({ ok: true, id: parsed.data.id });
    }
    catch (err) {
        if (handlePgError(err, res))
            return;
        next(err);
    }
});
hrmsRouter.delete("/billing/invoices/:id", async (req, res, next) => {
    try {
        const id = String(req.params.id);
        const ok = await billingRepo.deleteInvoice(id);
        if (ok) {
            await logAudit({
                actor: req.user?.username,
                action: "DELETE",
                entityType: "gst_invoice",
                entityId: id,
            });
        }
        res.json({ ok });
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.get("/billing/payments", async (req, res, next) => {
    try {
        const invoiceId = typeof req.query.invoiceId === "string" ? req.query.invoiceId : undefined;
        res.json(await billingRepo.listPayments(invoiceId));
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/billing/payments", async (req, res, next) => {
    try {
        const schema = z.object({
            id: z.string().optional(),
            invoiceId: z.string().min(1),
            paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            amount: z.number().positive(),
            paymentMode: z.string().optional(),
            referenceNo: z.string().optional(),
            notes: z.string().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid payment payload", details: parsed.error.flatten() });
            return;
        }
        const result = await billingRepo.recordPayment(parsed.data);
        await logAudit({
            actor: req.user?.username,
            action: "RECORD_PAYMENT",
            entityType: "customer_payment",
            entityId: result.id,
            details: { invoiceId: result.invoiceId, amount: parsed.data.amount, status: result.status },
        });
        res.status(201).json(result);
    }
    catch (err) {
        next(err);
    }
});
// ============================================================
// BIOMETRIC DEVICES & PUNCH LOGS (Database Config/Storage Only)
// ============================================================
hrmsRouter.get("/devices", async (_req, res, next) => {
    try {
        res.json(await devicesRepo.listDevices());
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.post("/devices", async (req, res, next) => {
    try {
        const schema = z.object({
            id: z.string().min(1),
            deviceId: z.string().min(1),
            name: z.string().min(1),
            model: z.string().min(1),
            ipAddress: z.string().min(1),
            location: z.string().min(1),
            status: z.enum(["Connected", "Disconnected", "Syncing", "Error"]).default("Connected"),
            lastSync: z.string().optional(),
            totalPunchRecords: z.number().int().min(0).default(0),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: "Invalid device payload" });
            return;
        }
        const saved = await devicesRepo.upsertDevice(parsed.data);
        await logAudit({
            actor: req.user?.username,
            action: "UPSERT",
            entityType: "biometric_device",
            entityId: saved.id,
        });
        res.json(saved);
    }
    catch (err) {
        if (handlePgError(err, res))
            return;
        next(err);
    }
});
hrmsRouter.delete("/devices/:id", async (req, res, next) => {
    try {
        const id = String(req.params.id);
        const ok = await devicesRepo.deleteDevice(id);
        if (ok) {
            await logAudit({
                actor: req.user?.username,
                action: "DELETE",
                entityType: "biometric_device",
                entityId: id,
            });
        }
        res.json({ ok });
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.get("/devices/logs", async (req, res, next) => {
    try {
        const limit = Number(req.query.limit || 200);
        res.json(await devicesRepo.listPunchLogs(limit));
    }
    catch (err) {
        next(err);
    }
});
// ============================================================
// COMPANY SETTINGS
// ============================================================
hrmsRouter.get("/settings", async (_req, res, next) => {
    try {
        res.json({ settings: await settingsRepo.get() });
    }
    catch (err) {
        next(err);
    }
});
hrmsRouter.put("/settings", async (req, res, next) => {
    try {
        const settings = req.body?.settings ?? req.body;
        if (!settings || typeof settings !== "object") {
            res.status(400).json({ error: "Invalid settings payload" });
            return;
        }
        const saved = await settingsRepo.save(settings);
        await logAudit({
            actor: req.user?.username,
            action: "UPDATE",
            entityType: "company_settings",
            entityId: "default",
        });
        res.json({ settings: saved });
    }
    catch (err) {
        next(err);
    }
});
