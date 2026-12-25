import { db } from "../config/database.js";

function requirePool() {
  const pool = db.getPool();
  if (!pool) {
    throw new Error("PostgreSQL connection is not available");
  }
  return pool;
}

function toIsoDate(val: unknown): string {
  if (!val) return "";
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

// ============================================================
// EMPLOYEES
// ============================================================

export interface EmployeeRow {
  id: string;
  rNo?: number;
  fullName: string;
  fullNameTa?: string;
  photo?: string;
  phone: string;
  address: string;
  department: string;
  designation: string;
  joiningDate: string;
  biometricId: string;
  monthlySalary: number;
  status: "Active" | "Inactive";
  shift?: string;
  leaveBalance: { casual: number; sick: number; earned: number };
  biometricPin?: string;
  deviceName?: string;
  adminDisplayName?: string;
  deviceUserRowId?: number;
  mappingStatus?: "Mapped" | "Unmapped";
  deviceStatus?: "Active" | "Inactive";
  rosterSource?: "Biometric" | "Manual";
  shiftAssignment?: "SHIFT_1" | "SHIFT_2" | "BOTH" | null;
  shift1Salary?: number | null;
  shift2Salary?: number | null;
  fullShiftSalary?: number | null;
  halfShiftSalary?: number | null;
  salaryEffectiveDate?: string | null;
  salaryConfigured?: boolean;
  attendanceOnly?: boolean;
}

function isSalaryConfigured(
  assignment: "SHIFT_1" | "SHIFT_2" | "BOTH" | null,
  s1: number | null,
  s2: number | null
): boolean {
  if (!assignment) return false;
  if (assignment === "SHIFT_1") return s1 !== null && Number.isFinite(s1);
  if (assignment === "SHIFT_2") return s2 !== null && Number.isFinite(s2);
  return (
    s1 !== null &&
    Number.isFinite(s1) &&
    s2 !== null &&
    Number.isFinite(s2)
  );
}

function mapEmployeeRow(r: Record<string, unknown>): EmployeeRow {
  const shiftAssignment =
    r.shift_assignment === "SHIFT_1" ||
    r.shift_assignment === "SHIFT_2" ||
    r.shift_assignment === "BOTH"
      ? r.shift_assignment
      : null;
  const shift1Salary = r.shift1_salary != null ? Number(r.shift1_salary) : null;
  const shift2Salary = r.shift2_salary != null ? Number(r.shift2_salary) : null;
  const fullShiftSalary = r.full_shift_salary != null ? Number(r.full_shift_salary) : null;
  const halfShiftSalary = r.half_shift_salary != null ? Number(r.half_shift_salary) : null;
  const salaryEffectiveDate = r.salary_effective_date_iso
    ? String(r.salary_effective_date_iso)
    : r.salary_effective_date
      ? toIsoDate(r.salary_effective_date)
      : null;

  return {
    id: String(r.id),
    rNo: r.r_no != null ? Number(r.r_no) : undefined,
    fullName: String(r.full_name),
    fullNameTa: r.full_name_ta ? String(r.full_name_ta) : undefined,
    photo: r.photo ? String(r.photo) : undefined,
    phone: String(r.phone),
    address: String(r.address || ""),
    department: String(r.department || "Stitching"),
    designation: String(r.designation || "Tailor / Sewing Operator"),
    joiningDate: toIsoDate(r.joining_date),
    biometricId: String(r.biometric_id),
    monthlySalary: Number(r.monthly_salary || 0),
    status: r.status === "Inactive" ? "Inactive" : "Active",
    shift: r.shift ? String(r.shift) : undefined,
    leaveBalance: {
      casual: Number(r.casual_leave_balance ?? 8),
      sick: Number(r.sick_leave_balance ?? 6),
      earned: Number(r.earned_leave_balance ?? 10),
    },
    shiftAssignment,
    shift1Salary,
    shift2Salary,
    fullShiftSalary,
    halfShiftSalary,
    salaryEffectiveDate,
    salaryConfigured: Boolean(r.attendance_only)
      ? false
      : (fullShiftSalary !== null && halfShiftSalary !== null) ||
        isSalaryConfigured(shiftAssignment, shift1Salary, shift2Salary),
    attendanceOnly: Boolean(r.attendance_only),
  };
}

export function mapBiometricRosterRow(r: Record<string, unknown>): EmployeeRow {
  const pin = String(r.biometric_pin || "").trim();
  const deviceName = String(r.device_name || "").trim();
  const adminDisplayName = r.admin_display_name
    ? String(r.admin_display_name).trim()
    : "";
  const displayName =
    adminDisplayName || deviceName || `Device User #${pin}`;
  const isMapped = Boolean(r.matched_employee_id && r.id);
  const deviceStatus: "Active" | "Inactive" =
    r.device_status === "Inactive" ? "Inactive" : "Active";

  if (isMapped) {
    const base = mapEmployeeRow(r);
    return {
      ...base,
      fullName: displayName,
      fullNameTa: undefined,
      biometricPin: pin,
      deviceName,
      adminDisplayName: adminDisplayName || undefined,
      deviceUserRowId: Number(r.device_user_row_id),
      mappingStatus: "Mapped",
      deviceStatus,
      rosterSource: "Biometric",
    };
  }

  return {
    id: `PIN-${pin}`,
    rNo: /^\d+$/.test(pin) ? Number(pin) : undefined,
    fullName: displayName,
    phone: "-",
    address: "",
    department: "Unassigned",
    designation: Number(r.privilege) === 14 ? "Device Admin" : "Biometric User",
    joiningDate: toIsoDate(r.first_seen_at),
    biometricId: `PIN-${pin}`,
    monthlySalary: 0,
    status: deviceStatus,
    leaveBalance: { casual: 0, sick: 0, earned: 0 },
    biometricPin: pin,
    deviceName,
    adminDisplayName: adminDisplayName || undefined,
    deviceUserRowId: Number(r.device_user_row_id),
    mappingStatus: "Unmapped",
    deviceStatus,
    rosterSource: "Biometric",
  };
}

export const employeesRepo = {
  async list(): Promise<EmployeeRow[]> {
    const pool = requirePool();
    const res = await pool.query(
      `SELECT * FROM employees ORDER BY COALESCE(r_no, 999999) ASC, id ASC`
    );
    return res.rows.map(mapEmployeeRow);
  },

  async listBiometricRoster(): Promise<EmployeeRow[]> {
    const pool = requirePool();
    const res = await pool.query(
      `SELECT u.id AS device_user_row_id,
              u.device_id,
              u.device_uid,
              u.biometric_pin,
              u.device_name,
              u.admin_display_name,
              u.privilege,
              u.matched_employee_id,
              u.mapping_status,
              u.device_status,
              u.first_seen_at,
              e.id,
              e.r_no,
              e.full_name,
              e.full_name_ta,
              e.photo,
              e.phone,
              e.address,
              e.department,
              e.designation,
              e.joining_date,
              e.biometric_id,
              e.monthly_salary,
              e.status,
              e.shift,
              e.shift_assignment,
              e.shift1_salary,
              e.shift2_salary,
              e.full_shift_salary,
              e.half_shift_salary,
              e.attendance_only,
              TO_CHAR(e.salary_effective_date, 'YYYY-MM-DD') AS salary_effective_date_iso,
              e.casual_leave_balance,
              e.sick_leave_balance,
              e.earned_leave_balance
       FROM biometric_device_users u
       LEFT JOIN employees e ON e.id = u.matched_employee_id
       ORDER BY CASE WHEN u.biometric_pin ~ '^\\d+$' THEN u.biometric_pin::int ELSE 999999 END ASC,
                u.biometric_pin ASC`
    );
    return res.rows.map(mapBiometricRosterRow);
  },

  async getById(id: string): Promise<EmployeeRow | null> {
    const pool = requirePool();
    const res = await pool.query(`SELECT * FROM employees WHERE id = $1`, [id]);
    return res.rows[0] ? mapEmployeeRow(res.rows[0]) : null;
  },

  async updateSalary(
    id: string,
    input: {
      attendanceOnly?: boolean;
      shiftAssignment: "SHIFT_1" | "SHIFT_2" | "BOTH" | null;
      shift1Salary: number | null;
      shift2Salary: number | null;
      fullShiftSalary?: number | null;
      halfShiftSalary?: number | null;
      salaryEffectiveDate: string;
    },
    actor = "admin"
  ): Promise<{ previous: EmployeeRow; updated: EmployeeRow } | null> {
    const pool = requirePool();
    const prevRes = await pool.query(`SELECT * FROM employees WHERE id = $1`, [id]);
    if (!prevRes.rows[0]) return null;
    const previous = mapEmployeeRow(prevRes.rows[0]);
    const isAttendanceOnly = Boolean(input.attendanceOnly);
    const hasCustomFullHalf =
      !isAttendanceOnly &&
      input.fullShiftSalary !== undefined &&
      input.halfShiftSalary !== undefined;

    const upd = await pool.query(
      `UPDATE employees
       SET attendance_only = $1,
           shift_assignment = $2,
           shift1_salary = $3,
           shift2_salary = $4,
           full_shift_salary = $5,
           half_shift_salary = $6,
           salary_effective_date = $7::date,
           salary_updated_by = $8,
           salary_updated_at = NOW(),
           updated_at = NOW()
       WHERE id = $9
       RETURNING *, TO_CHAR(salary_effective_date, 'YYYY-MM-DD') AS salary_effective_date_iso`,
      [
        isAttendanceOnly,
        isAttendanceOnly ? null : input.shiftAssignment,
        isAttendanceOnly ? null : input.shift1Salary,
        isAttendanceOnly ? null : input.shift2Salary,
        isAttendanceOnly
          ? null
          : hasCustomFullHalf
            ? input.fullShiftSalary ?? null
            : previous.fullShiftSalary ?? null,
        isAttendanceOnly
          ? null
          : hasCustomFullHalf
            ? input.halfShiftSalary ?? null
            : previous.halfShiftSalary ?? null,
        input.salaryEffectiveDate,
        actor,
        id,
      ]
    );
    return { previous, updated: mapEmployeeRow(upd.rows[0]) };
  },

  async create(emp: EmployeeRow): Promise<EmployeeRow> {
    const pool = requirePool();
    const res = await pool.query(
      `INSERT INTO employees (
        id, r_no, full_name, full_name_ta, photo, phone, address,
        department, designation, joining_date, biometric_id, monthly_salary,
        status, shift, casual_leave_balance, sick_leave_balance, earned_leave_balance
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
      RETURNING *`,
      [
        emp.id,
        emp.rNo ?? null,
        emp.fullName,
        emp.fullNameTa ?? null,
        emp.photo ?? null,
        emp.phone,
        emp.address || "",
        emp.department || "Stitching",
        emp.designation || "Tailor / Sewing Operator",
        emp.joiningDate,
        emp.biometricId,
        emp.monthlySalary,
        emp.status || "Active",
        emp.shift ?? null,
        emp.leaveBalance?.casual ?? 8,
        emp.leaveBalance?.sick ?? 6,
        emp.leaveBalance?.earned ?? 10,
      ]
    );
    return mapEmployeeRow(res.rows[0]);
  },

  async update(id: string, patch: Partial<EmployeeRow>): Promise<EmployeeRow | null> {
    const pool = requirePool();
    const existing = await this.getById(id);
    if (!existing) return null;
    const merged: EmployeeRow = {
      ...existing,
      ...patch,
      id: existing.id,
      leaveBalance: {
        ...existing.leaveBalance,
        ...(patch.leaveBalance || {}),
      },
    };
    const res = await pool.query(
      `UPDATE employees SET
        r_no = $2,
        full_name = $3,
        full_name_ta = $4,
        photo = $5,
        phone = $6,
        address = $7,
        department = $8,
        designation = $9,
        joining_date = $10,
        biometric_id = $11,
        monthly_salary = $12,
        status = $13,
        shift = $14,
        casual_leave_balance = $15,
        sick_leave_balance = $16,
        earned_leave_balance = $17,
        updated_at = NOW()
      WHERE id = $1
      RETURNING *`,
      [
        id,
        merged.rNo ?? null,
        merged.fullName,
        merged.fullNameTa ?? null,
        merged.photo ?? null,
        merged.phone,
        merged.address,
        merged.department,
        merged.designation,
        merged.joiningDate,
        merged.biometricId,
        merged.monthlySalary,
        merged.status,
        merged.shift ?? null,
        merged.leaveBalance.casual,
        merged.leaveBalance.sick,
        merged.leaveBalance.earned,
      ]
    );
    return res.rows[0] ? mapEmployeeRow(res.rows[0]) : null;
  },

  async remove(id: string): Promise<boolean> {
    const pool = requirePool();
    const res = await pool.query(`DELETE FROM employees WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  },
};

// ============================================================
// ATTENDANCE & HOLIDAYS
// ============================================================

export interface AttendanceRow {
  id: string;
  employeeId: string;
  date: string;
  checkIn: string;
  checkOut: string;
  workingHours: number;
  overtimeHours: number;
  status: string;
  source: string;
  isLate: boolean;
  lateMinutes: number;
  notes: string;
  shift1Completed: boolean;
  shift2Completed: boolean;
  shift1Pay: number;
  shift2Pay: number;
  dailyWage: number;
  shiftBreakdown: string;
  missingPunch: boolean;
  pendingVerification: boolean;
  verificationStatus: "Verified" | "Pending";
  approvedWage?: number;
  correctedByAdmin: boolean;
  assignedShift?: "SHIFT_1" | "SHIFT_2" | "BOTH" | null;
  autoCalculatedWage?: number;
  correctionReason?: string;
  correctedBy?: string;
  correctedAt?: string;
}

function mapAttendanceRow(r: Record<string, unknown>): AttendanceRow {
  const date = toIsoDate(r.work_date_iso ?? r.work_date);
  const employeeId = String(r.employee_id);
  const assignedShift =
    r.assigned_shift === "SHIFT_1" ||
    r.assigned_shift === "SHIFT_2" ||
    r.assigned_shift === "BOTH"
      ? r.assigned_shift
      : null;
  return {
    id: `ATT-${date}-${employeeId}`,
    employeeId,
    date,
    checkIn: String(r.check_in || ""),
    checkOut: String(r.check_out || ""),
    workingHours: Number(r.working_hours || 0),
    overtimeHours: Number(r.overtime_hours || 0),
    status: String(r.status || "Present"),
    source: String(r.source || "Manual"),
    isLate: Boolean(r.is_late),
    lateMinutes: Number(r.late_minutes || 0),
    notes: String(r.notes || ""),
    shift1Completed: Boolean(r.shift1_completed),
    shift2Completed: Boolean(r.shift2_completed),
    shift1Pay: Number(r.shift1_pay || 0),
    shift2Pay: Number(r.shift2_pay || 0),
    dailyWage: Number(r.daily_wage || 0),
    shiftBreakdown: String(r.shift_breakdown || "None"),
    missingPunch: Boolean(r.missing_punch),
    pendingVerification: Boolean(r.pending_verification),
    verificationStatus: r.verification_status === "Pending" ? "Pending" : "Verified",
    approvedWage: r.approved_wage != null ? Number(r.approved_wage) : undefined,
    correctedByAdmin: Boolean(r.corrected_by_admin),
    assignedShift,
    autoCalculatedWage:
      r.auto_calculated_wage != null
        ? Number(r.auto_calculated_wage)
        : Number(r.daily_wage || 0),
    correctionReason: r.correction_reason ? String(r.correction_reason) : undefined,
    correctedBy: r.corrected_by ? String(r.corrected_by) : undefined,
    correctedAt: r.corrected_at ? new Date(String(r.corrected_at)).toISOString() : undefined,
  };
}

export const attendanceRepo = {
  async list(filters?: { date?: string; monthPrefix?: string; employeeId?: string }): Promise<AttendanceRow[]> {
    const pool = requirePool();
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filters?.date) {
      params.push(filters.date);
      clauses.push(`aw.work_date = $${params.length}`);
    }
    if (filters?.monthPrefix) {
      params.push(`${filters.monthPrefix}%`);
      clauses.push(`TO_CHAR(aw.work_date, 'YYYY-MM-DD') LIKE $${params.length}`);
    }
    if (filters?.employeeId) {
      params.push(filters.employeeId);
      clauses.push(`aw.employee_id = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const res = await pool.query(
      `SELECT aw.*, TO_CHAR(aw.work_date, 'YYYY-MM-DD') AS work_date_iso
       FROM attendance_wages aw
       ${where}
       ORDER BY aw.work_date DESC, aw.employee_id ASC`,
      params
    );
    return res.rows.map(mapAttendanceRow);
  },

  async upsert(rec: Partial<AttendanceRow> & { employeeId: string; date: string }): Promise<AttendanceRow> {
    const pool = requirePool();
    const res = await pool.query(
      `INSERT INTO attendance_wages (
        employee_id, work_date, check_in, check_out, working_hours, overtime_hours,
        status, source, is_late, late_minutes, notes,
        shift1_completed, shift2_completed, shift1_pay, shift2_pay, daily_wage,
        shift_breakdown, missing_punch, pending_verification, verification_status,
        approved_wage, corrected_by_admin, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,NOW())
      ON CONFLICT (employee_id, work_date) DO UPDATE SET
        check_in = EXCLUDED.check_in,
        check_out = EXCLUDED.check_out,
        working_hours = EXCLUDED.working_hours,
        overtime_hours = EXCLUDED.overtime_hours,
        status = EXCLUDED.status,
        source = EXCLUDED.source,
        is_late = EXCLUDED.is_late,
        late_minutes = EXCLUDED.late_minutes,
        notes = EXCLUDED.notes,
        shift1_completed = EXCLUDED.shift1_completed,
        shift2_completed = EXCLUDED.shift2_completed,
        shift1_pay = EXCLUDED.shift1_pay,
        shift2_pay = EXCLUDED.shift2_pay,
        daily_wage = EXCLUDED.daily_wage,
        shift_breakdown = EXCLUDED.shift_breakdown,
        missing_punch = EXCLUDED.missing_punch,
        pending_verification = EXCLUDED.pending_verification,
        verification_status = EXCLUDED.verification_status,
        approved_wage = EXCLUDED.approved_wage,
        corrected_by_admin = EXCLUDED.corrected_by_admin,
        updated_at = NOW()
      RETURNING *`,
      [
        rec.employeeId,
        rec.date,
        rec.checkIn || "",
        rec.checkOut || "",
        rec.workingHours ?? 0,
        rec.overtimeHours ?? 0,
        rec.status || "Present",
        rec.source || "Manual",
        Boolean(rec.isLate),
        rec.lateMinutes ?? 0,
        rec.notes || "",
        Boolean(rec.shift1Completed),
        Boolean(rec.shift2Completed),
        rec.shift1Pay ?? 0,
        rec.shift2Pay ?? 0,
        rec.dailyWage ?? 0,
        rec.shiftBreakdown || "None",
        Boolean(rec.missingPunch),
        Boolean(rec.pendingVerification),
        rec.verificationStatus || "Verified",
        rec.approvedWage ?? null,
        Boolean(rec.correctedByAdmin),
      ]
    );
    return mapAttendanceRow(res.rows[0]);
  },

  async saveManualWageCorrection(
    employeeId: string,
    workDate: string,
    input: { manualWage: number; reason?: string },
    actor = "admin"
  ): Promise<
    | { attendanceOnlyBlocked: true }
    | { previous: AttendanceRow; updated: AttendanceRow; finalizedPayrollLocked: boolean; attendanceOnlyBlocked?: false }
    | null
  > {
    const pool = requirePool();
    const empRes = await pool.query(
      `SELECT COALESCE(attendance_only, FALSE) AS attendance_only FROM employees WHERE id = $1`,
      [employeeId]
    );
    if (empRes.rows[0]?.attendance_only) {
      return { attendanceOnlyBlocked: true };
    }

    const prevRes = await pool.query(
      `SELECT *, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date_iso
       FROM attendance_wages
       WHERE employee_id = $1 AND work_date = $2::date`,
      [employeeId, workDate]
    );
    if (!prevRes.rows[0]) return null;
    const previous = mapAttendanceRow(prevRes.rows[0]);

    const lockRes = await pool.query(
      `SELECT 1
       FROM payroll_runs pr
       LEFT JOIN payroll_records rec ON rec.run_id = pr.id AND rec.employee_id = $1
       WHERE pr.year = EXTRACT(YEAR FROM $2::date)::int
         AND pr.month = EXTRACT(MONTH FROM $2::date)::int
         AND pr.status = 'Approved'
       LIMIT 1`,
      [employeeId, workDate]
    );
    const finalizedPayrollLocked = Boolean(lockRes.rows[0]);

    const upd = await pool.query(
      `UPDATE attendance_wages
       SET auto_calculated_wage = COALESCE(auto_calculated_wage, daily_wage),
           approved_wage = $1,
           daily_wage = $1,
           corrected_by_admin = TRUE,
           correction_reason = NULLIF(TRIM($2), ''),
           corrected_by = $3,
           corrected_at = NOW(),
           verification_status = 'Verified',
           pending_verification = FALSE,
           updated_at = NOW()
       WHERE employee_id = $4 AND work_date = $5::date
       RETURNING *, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date_iso`,
      [input.manualWage, input.reason || "", actor, employeeId, workDate]
    );
    return {
      previous,
      updated: mapAttendanceRow(upd.rows[0]),
      finalizedPayrollLocked,
    };
  },

  async listHolidays() {
    const pool = requirePool();
    const res = await pool.query(
      `SELECT id, name, name_ta AS "nameTa", holiday_date, type FROM holidays ORDER BY holiday_date ASC`
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      nameTa: String(r.nameTa),
      date: toIsoDate(r.holiday_date),
      type: r.type === "Company" ? "Company" : "Public",
    }));
  },

  async upsertHoliday(h: { id: string; name: string; nameTa: string; date: string; type: "Public" | "Company" }) {
    const pool = requirePool();
    const res = await pool.query(
      `INSERT INTO holidays (id, name, name_ta, holiday_date, type)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (holiday_date) DO UPDATE SET
         name = EXCLUDED.name,
         name_ta = EXCLUDED.name_ta,
         type = EXCLUDED.type
       RETURNING id, name, name_ta AS "nameTa", holiday_date, type`,
      [h.id, h.name, h.nameTa, h.date, h.type]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      name: String(r.name),
      nameTa: String(r.nameTa),
      date: toIsoDate(r.holiday_date),
      type: r.type as "Public" | "Company",
    };
  },

  async deleteHoliday(id: string): Promise<boolean> {
    const pool = requirePool();
    const res = await pool.query(`DELETE FROM holidays WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  },

  async listWeeklyReports() {
    const pool = requirePool();
    const res = await pool.query(
      `SELECT * FROM weekly_salary_reports ORDER BY week_start DESC`
    );
    return res.rows.map((r) => ({
      id: `WEEK-${toIsoDate(r.week_start)}`,
      weekStart: toIsoDate(r.week_start),
      weekEnd: toIsoDate(r.week_end),
      isCurrentWeek: false,
      totalPayable: Number(r.total_payable || 0),
      totalDayShifts: Number(r.total_day_shifts || 0),
      totalFullDays: Number(r.total_full_days || 0),
      pendingVerifications: Number(r.pending_verifications || 0),
      missingPunches: Number(r.missing_punches || 0),
      employees: Array.isArray(r.report_json) ? r.report_json : [],
      updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
    }));
  },

  async upsertWeeklyReport(rep: {
    weekStart: string;
    weekEnd: string;
    totalPayable: number;
    totalDayShifts: number;
    totalFullDays: number;
    pendingVerifications: number;
    missingPunches: number;
    employees: unknown[];
  }) {
    const pool = requirePool();
    await pool.query(
      `INSERT INTO weekly_salary_reports (
        week_start, week_end, total_payable, total_day_shifts, total_full_days,
        pending_verifications, missing_punches, report_json, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,NOW())
      ON CONFLICT (week_start) DO UPDATE SET
        week_end = EXCLUDED.week_end,
        total_payable = EXCLUDED.total_payable,
        total_day_shifts = EXCLUDED.total_day_shifts,
        total_full_days = EXCLUDED.total_full_days,
        pending_verifications = EXCLUDED.pending_verifications,
        missing_punches = EXCLUDED.missing_punches,
        report_json = EXCLUDED.report_json,
        updated_at = NOW()`,
      [
        rep.weekStart,
        rep.weekEnd,
        rep.totalPayable,
        rep.totalDayShifts,
        rep.totalFullDays,
        rep.pendingVerifications,
        rep.missingPunches,
        JSON.stringify(rep.employees || []),
      ]
    );
  },
};

// ============================================================
// LEAVE REQUESTS
// ============================================================

export const leavesRepo = {
  async list() {
    const pool = requirePool();
    const res = await pool.query(
      `SELECT * FROM leave_requests ORDER BY applied_at DESC, id DESC`
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      employeeId: String(r.employee_id),
      employeeName: String(r.employee_name || ""),
      department: String(r.department || ""),
      leaveType: String(r.leave_type),
      fromDate: toIsoDate(r.from_date),
      toDate: toIsoDate(r.to_date),
      days: Number(r.days),
      reason: String(r.reason),
      status: String(r.status),
      appliedAt: toIsoDate(r.applied_at),
      reviewedAt: r.reviewed_at ? toIsoDate(r.reviewed_at) : undefined,
      reviewNote: r.review_note ? String(r.review_note) : undefined,
    }));
  },

  async create(reqData: {
    id?: string;
    employeeId: string;
    leaveType: string;
    fromDate: string;
    toDate: string;
    reason: string;
  }) {
    const pool = requirePool();
    const emp = await employeesRepo.getById(reqData.employeeId);
    if (!emp) {
      throw new Error("Employee not found");
    }
    const from = new Date(reqData.fromDate);
    const to = new Date(reqData.toDate);
    const diff = Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
    const days = Math.max(1, Number.isNaN(diff) ? 1 : diff + 1);
    const id =
      reqData.id ||
      `LEV-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
    const appliedAt = new Date().toISOString().slice(0, 10);

    const res = await pool.query(
      `INSERT INTO leave_requests (
        id, employee_id, employee_name, department, leave_type,
        from_date, to_date, days, reason, status, applied_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Pending',$10)
      RETURNING *`,
      [
        id,
        emp.id,
        emp.fullName,
        emp.department,
        reqData.leaveType,
        reqData.fromDate,
        reqData.toDate,
        days,
        reqData.reason.trim(),
        appliedAt,
      ]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      employeeId: String(r.employee_id),
      employeeName: String(r.employee_name),
      department: String(r.department),
      leaveType: String(r.leave_type),
      fromDate: toIsoDate(r.from_date),
      toDate: toIsoDate(r.to_date),
      days: Number(r.days),
      reason: String(r.reason),
      status: String(r.status),
      appliedAt: toIsoDate(r.applied_at),
    };
  },

  async review(id: string, decision: "Approved" | "Rejected", reviewNote?: string) {
    const pool = requirePool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const existingRes = await client.query(
        `SELECT * FROM leave_requests WHERE id = $1 FOR UPDATE`,
        [id]
      );
      if (!existingRes.rows[0]) {
        await client.query("ROLLBACK");
        return null;
      }
      const cur = existingRes.rows[0];
      const reviewedAt = new Date().toISOString().slice(0, 10);

      const updRes = await client.query(
        `UPDATE leave_requests
         SET status = $2, reviewed_at = $3, review_note = $4, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id, decision, reviewedAt, reviewNote?.trim() || cur.review_note || ""]
      );

      if (decision === "Approved" && cur.status !== "Approved") {
        const days = Number(cur.days || 1);
        if (cur.leave_type === "Casual Leave") {
          await client.query(
            `UPDATE employees SET casual_leave_balance = GREATEST(0, casual_leave_balance - $2), updated_at = NOW() WHERE id = $1`,
            [cur.employee_id, days]
          );
        } else if (cur.leave_type === "Sick Leave") {
          await client.query(
            `UPDATE employees SET sick_leave_balance = GREATEST(0, sick_leave_balance - $2), updated_at = NOW() WHERE id = $1`,
            [cur.employee_id, days]
          );
        } else if (cur.leave_type === "Earned Leave") {
          await client.query(
            `UPDATE employees SET earned_leave_balance = GREATEST(0, earned_leave_balance - $2), updated_at = NOW() WHERE id = $1`,
            [cur.employee_id, days]
          );
        }

        // Sync approved leave days into attendance_wages
        const start = new Date(toIsoDate(cur.from_date));
        const end = new Date(toIsoDate(cur.to_date));
        const attStatus = cur.leave_type === "Unpaid Leave" ? "Unpaid Leave" : "Paid Leave";
        const cursor = new Date(start);
        let guard = 0;
        while (cursor <= end && guard < 31) {
          const dStr = cursor.toISOString().slice(0, 10);
          await client.query(
            `INSERT INTO attendance_wages (employee_id, work_date, status, source, notes, updated_at)
             VALUES ($1, $2, $3, 'Manual', $4, NOW())
             ON CONFLICT (employee_id, work_date) DO UPDATE SET
               status = EXCLUDED.status,
               notes = EXCLUDED.notes,
               updated_at = NOW()
             WHERE attendance_wages.corrected_by_admin = FALSE`,
            [cur.employee_id, dStr, attStatus, `${cur.leave_type}: ${cur.reason}`]
          );
          cursor.setDate(cursor.getDate() + 1);
          guard += 1;
        }
      }

      await client.query("COMMIT");
      const r = updRes.rows[0];
      return {
        id: String(r.id),
        employeeId: String(r.employee_id),
        employeeName: String(r.employee_name),
        department: String(r.department),
        leaveType: String(r.leave_type),
        fromDate: toIsoDate(r.from_date),
        toDate: toIsoDate(r.to_date),
        days: Number(r.days),
        reason: String(r.reason),
        status: String(r.status),
        appliedAt: toIsoDate(r.applied_at),
        reviewedAt: r.reviewed_at ? toIsoDate(r.reviewed_at) : undefined,
        reviewNote: r.review_note ? String(r.review_note) : undefined,
      };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  },
};

// ============================================================
// PAYROLL RUNS & RECORDS
// ============================================================

export const payrollRepo = {
  async listRuns() {
    const pool = requirePool();
    const runsRes = await pool.query(
      `SELECT * FROM payroll_runs ORDER BY year DESC, month DESC`
    );
    const recRes = await pool.query(
      `SELECT * FROM payroll_records ORDER BY employee_id ASC`
    );
    const recByRun = new Map<string, unknown[]>();
    for (const r of recRes.rows) {
      const runId = String(r.run_id);
      const arr = recByRun.get(runId) || [];
      arr.push({
        id: String(r.id),
        month: Number(r.month),
        year: Number(r.year),
        employeeId: String(r.employee_id),
        employeeName: String(r.employee_name),
        department: String(r.department),
        designation: String(r.designation),
        monthlySalary: Number(r.monthly_salary),
        basicSalary: Number(r.basic_salary),
        workingDays: Number(r.working_days),
        presentDays: Number(r.present_days),
        halfDays: Number(r.half_days),
        paidLeaveDays: Number(r.paid_leave_days),
        unpaidLeaveDays: Number(r.unpaid_leave_days),
        absentDays: Number(r.absent_days),
        overtimeHours: Number(r.overtime_hours),
        overtimeAmount: Number(r.overtime_amount),
        bonus: Number(r.bonus),
        advanceSalary: Number(r.advance_salary),
        deductions: Number(r.deductions),
        absentDeduction: Number(r.absent_deduction),
        grossEarned: Number(r.gross_earned),
        netSalary: Number(r.net_salary),
        status: r.status === "Approved" ? "Approved" : "Draft",
        approvedAt: r.approved_at ? new Date(r.approved_at).toISOString() : undefined,
      });
      recByRun.set(runId, arr);
    }

    return runsRes.rows.map((r) => ({
      id: String(r.id),
      month: Number(r.month),
      year: Number(r.year),
      generatedAt: new Date(r.generated_at).toISOString(),
      status: r.status === "Approved" ? "Approved" : "Draft",
      approvedAt: r.approved_at ? new Date(r.approved_at).toISOString() : undefined,
      approvedBy: r.approved_by ? String(r.approved_by) : undefined,
      totalEmployees: Number(r.total_employees),
      totalNetSalary: Number(r.total_net_salary),
      records: recByRun.get(String(r.id)) || [],
    }));
  },

  async saveRun(run: {
    id: string;
    month: number;
    year: number;
    generatedAt: string;
    status: "Draft" | "Approved";
    approvedAt?: string;
    approvedBy?: string;
    totalEmployees: number;
    totalNetSalary: number;
    records: Array<Record<string, unknown>>;
  }) {
    const pool = requirePool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO payroll_runs (
          id, month, year, generated_at, status, approved_at, approved_by, total_employees, total_net_salary
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT (month, year) DO UPDATE SET
          generated_at = EXCLUDED.generated_at,
          status = EXCLUDED.status,
          approved_at = EXCLUDED.approved_at,
          approved_by = EXCLUDED.approved_by,
          total_employees = EXCLUDED.total_employees,
          total_net_salary = EXCLUDED.total_net_salary`,
        [
          run.id,
          run.month,
          run.year,
          run.generatedAt,
          run.status,
          run.approvedAt ?? null,
          run.approvedBy ?? null,
          run.totalEmployees,
          run.totalNetSalary,
        ]
      );

      for (const rec of run.records) {
        await client.query(
          `INSERT INTO payroll_records (
            id, run_id, employee_id, employee_name, department, designation,
            month, year, monthly_salary, basic_salary, working_days, present_days,
            half_days, paid_leave_days, unpaid_leave_days, absent_days,
            overtime_hours, overtime_amount, bonus, advance_salary, deductions,
            absent_deduction, gross_earned, net_salary, status, approved_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
          ON CONFLICT (month, year, employee_id) DO UPDATE SET
            monthly_salary = EXCLUDED.monthly_salary,
            basic_salary = EXCLUDED.basic_salary,
            working_days = EXCLUDED.working_days,
            present_days = EXCLUDED.present_days,
            half_days = EXCLUDED.half_days,
            paid_leave_days = EXCLUDED.paid_leave_days,
            unpaid_leave_days = EXCLUDED.unpaid_leave_days,
            absent_days = EXCLUDED.absent_days,
            overtime_hours = EXCLUDED.overtime_hours,
            overtime_amount = EXCLUDED.overtime_amount,
            bonus = EXCLUDED.bonus,
            advance_salary = EXCLUDED.advance_salary,
            deductions = EXCLUDED.deductions,
            absent_deduction = EXCLUDED.absent_deduction,
            gross_earned = EXCLUDED.gross_earned,
            net_salary = EXCLUDED.net_salary,
            status = EXCLUDED.status,
            approved_at = EXCLUDED.approved_at`,
          [
            rec.id,
            run.id,
            rec.employeeId,
            rec.employeeName,
            rec.department,
            rec.designation,
            run.month,
            run.year,
            rec.monthlySalary,
            rec.basicSalary,
            rec.workingDays,
            rec.presentDays,
            rec.halfDays,
            rec.paidLeaveDays,
            rec.unpaidLeaveDays,
            rec.absentDays,
            rec.overtimeHours,
            rec.overtimeAmount,
            rec.bonus,
            rec.advanceSalary,
            rec.deductions,
            rec.absentDeduction,
            rec.grossEarned,
            rec.netSalary,
            rec.status,
            rec.approvedAt ?? null,
          ]
        );
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  },
};

// ============================================================
// CUSTOMERS, BILLING (INVOICES) & PAYMENTS
// ============================================================

export const billingRepo = {
  async listParties() {
    const pool = requirePool();
    const res = await pool.query(`SELECT * FROM invoice_parties ORDER BY name ASC`);
    return res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      gstin: String(r.gstin || ""),
      address: String(r.address || ""),
      phone: String(r.phone || ""),
      state: String(r.state || "Tamil Nadu"),
    }));
  },

  async upsertParty(p: { id: string; name: string; gstin: string; address: string; phone: string; state: string }) {
    const pool = requirePool();
    const res = await pool.query(
      `INSERT INTO invoice_parties (id, name, gstin, address, phone, state, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         gstin = EXCLUDED.gstin,
         address = EXCLUDED.address,
         phone = EXCLUDED.phone,
         state = EXCLUDED.state,
         updated_at = NOW()
       RETURNING *`,
      [p.id, p.name, p.gstin || "", p.address || "", p.phone || "", p.state || "Tamil Nadu"]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      name: String(r.name),
      gstin: String(r.gstin),
      address: String(r.address),
      phone: String(r.phone),
      state: String(r.state),
    };
  },

  async deleteParty(id: string): Promise<boolean> {
    const pool = requirePool();
    const res = await pool.query(`DELETE FROM invoice_parties WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  },

  async listCatalogItems() {
    const pool = requirePool();
    const res = await pool.query(`SELECT * FROM invoice_catalog_items ORDER BY description ASC`);
    return res.rows.map((r) => ({
      id: String(r.id),
      description: String(r.description),
      hsnCode: String(r.hsn_code || ""),
      uom: String(r.uom || "PCS"),
      defaultRate: Number(r.default_rate || 0),
      groupName: String(r.group_name || "GENERAL"),
    }));
  },

  async upsertCatalogItem(item: {
    id: string;
    description: string;
    hsnCode: string;
    uom: string;
    defaultRate: number;
    groupName: string;
  }) {
    const pool = requirePool();
    const res = await pool.query(
      `INSERT INTO invoice_catalog_items (id, description, hsn_code, uom, default_rate, group_name, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,NOW())
       ON CONFLICT (id) DO UPDATE SET
         description = EXCLUDED.description,
         hsn_code = EXCLUDED.hsn_code,
         uom = EXCLUDED.uom,
         default_rate = EXCLUDED.default_rate,
         group_name = EXCLUDED.group_name,
         updated_at = NOW()
       RETURNING *`,
      [item.id, item.description, item.hsnCode || "", item.uom || "PCS", item.defaultRate || 0, item.groupName || "GENERAL"]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      description: String(r.description),
      hsnCode: String(r.hsn_code),
      uom: String(r.uom),
      defaultRate: Number(r.default_rate),
      groupName: String(r.group_name),
    };
  },

  async deleteCatalogItem(id: string): Promise<boolean> {
    const pool = requirePool();
    const res = await pool.query(`DELETE FROM invoice_catalog_items WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  },

  async listInvoices() {
    const pool = requirePool();
    const invRes = await pool.query(`SELECT * FROM gst_invoices ORDER BY invoice_date DESC, created_at DESC`);
    const itemRes = await pool.query(`SELECT * FROM gst_invoice_items`);
    const taxRes = await pool.query(`SELECT * FROM gst_invoice_taxes`);

    const itemsByInv = new Map<string, unknown[]>();
    for (const r of itemRes.rows) {
      const k = String(r.invoice_id);
      const arr = itemsByInv.get(k) || [];
      arr.push({
        id: String(r.id),
        description: String(r.description),
        hsnCode: String(r.hsn_code || ""),
        qty: Number(r.qty),
        uom: String(r.uom),
        rate: Number(r.rate),
        amount: Number(r.amount),
      });
      itemsByInv.set(k, arr);
    }

    const taxesByInv = new Map<string, unknown[]>();
    for (const r of taxRes.rows) {
      const k = String(r.invoice_id);
      const arr = taxesByInv.get(k) || [];
      arr.push({
        id: String(r.id),
        taxName: String(r.tax_name),
        taxPercent: Number(r.tax_percent),
        value: Number(r.value),
      });
      taxesByInv.set(k, arr);
    }

    return invRes.rows.map((r) => ({
      id: String(r.id),
      invoiceKind: r.invoice_kind === "CASH" ? "CASH" : "GST",
      invoiceNo: String(r.invoice_no),
      invoiceDate: toIsoDate(r.invoice_date),
      invoiceTime: String(r.invoice_time || ""),
      partyId: String(r.party_id || ""),
      partyName: String(r.party_name),
      deliveryToId: String(r.delivery_to_id || ""),
      deliveryToName: String(r.delivery_to_name || ""),
      orderNo: String(r.order_no || ""),
      noOfCarton: String(r.no_of_carton || ""),
      headerHsnCode: String(r.header_hsn_code || ""),
      vehicleNo: String(r.vehicle_no || ""),
      ewayNo: String(r.eway_no || ""),
      transportName: String(r.transport_name || ""),
      groupName: String(r.group_name || "GENERAL"),
      items: itemsByInv.get(String(r.id)) || [],
      taxes: taxesByInv.get(String(r.id)) || [],
      totalQty: Number(r.total_qty || 0),
      totalRolls: String(r.total_rolls || ""),
      totalAmount: Number(r.total_amount || 0),
      gstAmount: Number(r.gst_amount || 0),
      otherChargesSign: r.other_charges_sign === "-" ? "-" : "+",
      otherCharges: Number(r.other_charges || 0),
      tcsPercent: Number(r.tcs_percent || 0),
      tcsAmount: Number(r.tcs_amount || 0),
      roundOff: Number(r.round_off || 0),
      netAmount: Number(r.net_amount || 0),
      notes: r.notes ? String(r.notes) : "",
      status: String(r.status || "Pending"),
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
  },

  async upsertInvoice(inv: Record<string, unknown>) {
    const pool = requirePool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const id = String(inv.id);
      await client.query(
        `INSERT INTO gst_invoices (
          id, invoice_kind, invoice_no, invoice_date, invoice_time,
          party_id, party_name, delivery_to_id, delivery_to_name,
          order_no, no_of_carton, header_hsn_code, vehicle_no, eway_no,
          transport_name, group_name, total_qty, total_rolls, total_amount,
          gst_amount, other_charges_sign, other_charges, tcs_percent, tcs_amount,
          round_off, net_amount, notes, status, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,NOW())
        ON CONFLICT (id) DO UPDATE SET
          invoice_kind = EXCLUDED.invoice_kind,
          invoice_no = EXCLUDED.invoice_no,
          invoice_date = EXCLUDED.invoice_date,
          invoice_time = EXCLUDED.invoice_time,
          party_id = EXCLUDED.party_id,
          party_name = EXCLUDED.party_name,
          delivery_to_id = EXCLUDED.delivery_to_id,
          delivery_to_name = EXCLUDED.delivery_to_name,
          order_no = EXCLUDED.order_no,
          no_of_carton = EXCLUDED.no_of_carton,
          header_hsn_code = EXCLUDED.header_hsn_code,
          vehicle_no = EXCLUDED.vehicle_no,
          eway_no = EXCLUDED.eway_no,
          transport_name = EXCLUDED.transport_name,
          group_name = EXCLUDED.group_name,
          total_qty = EXCLUDED.total_qty,
          total_rolls = EXCLUDED.total_rolls,
          total_amount = EXCLUDED.total_amount,
          gst_amount = EXCLUDED.gst_amount,
          other_charges_sign = EXCLUDED.other_charges_sign,
          other_charges = EXCLUDED.other_charges,
          tcs_percent = EXCLUDED.tcs_percent,
          tcs_amount = EXCLUDED.tcs_amount,
          round_off = EXCLUDED.round_off,
          net_amount = EXCLUDED.net_amount,
          notes = EXCLUDED.notes,
          status = EXCLUDED.status,
          updated_at = NOW()`,
        [
          id,
          inv.invoiceKind || "GST",
          inv.invoiceNo,
          inv.invoiceDate,
          inv.invoiceTime || "",
          inv.partyId || null,
          inv.partyName || "",
          inv.deliveryToId || null,
          inv.deliveryToName || "",
          inv.orderNo || "",
          inv.noOfCarton || "",
          inv.headerHsnCode || "",
          inv.vehicleNo || "",
          inv.ewayNo || "",
          inv.transportName || "",
          inv.groupName || "GENERAL",
          Number(inv.totalQty || 0),
          String(inv.totalRolls || ""),
          Number(inv.totalAmount || 0),
          Number(inv.gstAmount || 0),
          inv.otherChargesSign === "-" ? "-" : "+",
          Number(inv.otherCharges || 0),
          Number(inv.tcsPercent || 0),
          Number(inv.tcsAmount || 0),
          Number(inv.roundOff || 0),
          Number(inv.netAmount || 0),
          inv.notes || "",
          inv.status || "Pending",
          inv.createdAt || new Date().toISOString(),
        ]
      );

      await client.query(`DELETE FROM gst_invoice_items WHERE invoice_id = $1`, [id]);
      const items = Array.isArray(inv.items) ? (inv.items as Array<Record<string, unknown>>) : [];
      for (const item of items) {
        await client.query(
          `INSERT INTO gst_invoice_items (id, invoice_id, description, hsn_code, qty, uom, rate, amount)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            String(item.id || `${id}-${Math.random().toString(36).slice(2, 8)}`),
            id,
            String(item.description || ""),
            String(item.hsnCode || ""),
            Number(item.qty || 0),
            String(item.uom || "PCS"),
            Number(item.rate || 0),
            Number(item.amount || 0),
          ]
        );
      }

      await client.query(`DELETE FROM gst_invoice_taxes WHERE invoice_id = $1`, [id]);
      const taxes = Array.isArray(inv.taxes) ? (inv.taxes as Array<Record<string, unknown>>) : [];
      for (const tax of taxes) {
        await client.query(
          `INSERT INTO gst_invoice_taxes (id, invoice_id, tax_name, tax_percent, value)
           VALUES ($1,$2,$3,$4,$5)`,
          [
            String(tax.id || `${id}-${Math.random().toString(36).slice(2, 8)}`),
            id,
            String(tax.taxName || ""),
            Number(tax.taxPercent || 0),
            Number(tax.value || 0),
          ]
        );
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  },

  async deleteInvoice(id: string): Promise<boolean> {
    const pool = requirePool();
    const res = await pool.query(`DELETE FROM gst_invoices WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  },

  async listPayments(invoiceId?: string) {
    const pool = requirePool();
    const res = invoiceId
      ? await pool.query(
          `SELECT * FROM customer_payments WHERE invoice_id = $1 ORDER BY payment_date DESC, created_at DESC`,
          [invoiceId]
        )
      : await pool.query(`SELECT * FROM customer_payments ORDER BY payment_date DESC, created_at DESC`);
    return res.rows.map((r) => ({
      id: String(r.id),
      invoiceId: String(r.invoice_id),
      paymentDate: toIsoDate(r.payment_date),
      amount: Number(r.amount),
      paymentMode: String(r.payment_mode),
      referenceNo: r.reference_no ? String(r.reference_no) : "",
      notes: r.notes ? String(r.notes) : "",
      createdAt: new Date(r.created_at).toISOString(),
    }));
  },

  async recordPayment(input: {
    id?: string;
    invoiceId: string;
    paymentDate: string;
    amount: number;
    paymentMode?: string;
    referenceNo?: string;
    notes?: string;
  }) {
    const pool = requirePool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const invRes = await client.query(
        `SELECT id, net_amount FROM gst_invoices WHERE id = $1 FOR UPDATE`,
        [input.invoiceId]
      );
      if (!invRes.rows[0]) {
        await client.query("ROLLBACK");
        throw new Error("Invoice not found");
      }
      const netAmount = Number(invRes.rows[0].net_amount || 0);
      const id = input.id || `CPAY-${Date.now()}`;

      await client.query(
        `INSERT INTO customer_payments (id, invoice_id, payment_date, amount, payment_mode, reference_no, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          id,
          input.invoiceId,
          input.paymentDate,
          input.amount,
          input.paymentMode || "Bank Transfer",
          input.referenceNo || null,
          input.notes || null,
        ]
      );

      const sumRes = await client.query(
        `SELECT COALESCE(SUM(amount), 0)::numeric AS paid_total FROM customer_payments WHERE invoice_id = $1`,
        [input.invoiceId]
      );
      const paidTotal = Number(sumRes.rows[0].paid_total || 0);
      const nextStatus = paidTotal >= netAmount ? "Paid" : paidTotal > 0 ? "Partial" : "Pending";

      await client.query(
        `UPDATE gst_invoices SET status = $2, updated_at = NOW() WHERE id = $1`,
        [input.invoiceId, nextStatus]
      );

      await client.query("COMMIT");
      return { id, invoiceId: input.invoiceId, paidTotal, status: nextStatus };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  },
};

// ============================================================
// BIOMETRIC DEVICES & PUNCH LOGS (Database Storage Only)
// ============================================================

export const devicesRepo = {
  async listDevices() {
    const pool = requirePool();
    const res = await pool.query(`SELECT * FROM biometric_devices ORDER BY id ASC`);
    return res.rows.map((r) => ({
      id: String(r.id),
      deviceId: String(r.device_id),
      name: String(r.name),
      model: String(r.model),
      ipAddress: String(r.ip_address),
      location: String(r.location),
      status: String(r.status),
      lastSync: r.last_sync ? new Date(r.last_sync).toISOString() : new Date().toISOString(),
      totalPunchRecords: Number(r.total_punch_records || 0),
    }));
  },

  async upsertDevice(d: {
    id: string;
    deviceId: string;
    name: string;
    model: string;
    ipAddress: string;
    location: string;
    status: string;
    lastSync?: string;
    totalPunchRecords?: number;
  }) {
    const pool = requirePool();
    const res = await pool.query(
      `INSERT INTO biometric_devices (id, device_id, name, model, ip_address, location, status, last_sync, total_punch_records, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW())
       ON CONFLICT (id) DO UPDATE SET
         device_id = EXCLUDED.device_id,
         name = EXCLUDED.name,
         model = EXCLUDED.model,
         ip_address = EXCLUDED.ip_address,
         location = EXCLUDED.location,
         status = EXCLUDED.status,
         last_sync = EXCLUDED.last_sync,
         total_punch_records = EXCLUDED.total_punch_records,
         updated_at = NOW()
       RETURNING *`,
      [
        d.id,
        d.deviceId,
        d.name,
        d.model,
        d.ipAddress,
        d.location,
        d.status || "Connected",
        d.lastSync || new Date().toISOString(),
        d.totalPunchRecords ?? 0,
      ]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      deviceId: String(r.device_id),
      name: String(r.name),
      model: String(r.model),
      ipAddress: String(r.ip_address),
      location: String(r.location),
      status: String(r.status),
      lastSync: new Date(r.last_sync).toISOString(),
      totalPunchRecords: Number(r.total_punch_records),
    };
  },

  async deleteDevice(id: string): Promise<boolean> {
    const pool = requirePool();
    const res = await pool.query(`DELETE FROM biometric_devices WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  },

  async listPunchLogs(limit = 200) {
    const pool = requirePool();
    const res = await pool.query(
      `SELECT * FROM biometric_punch_logs ORDER BY punch_time DESC LIMIT $1`,
      [Math.min(1000, Math.max(1, limit))]
    );
    return res.rows.map((r) => ({
      id: `LOG-${r.id}`,
      deviceId: String(r.device_id),
      deviceName: String(r.device_name || r.device_id),
      biometricId: String(r.biometric_id),
      employeeId: String(r.employee_id),
      employeeName: String(r.employee_name || r.employee_id),
      punchTime: new Date(r.punch_time).toISOString().replace("T", " ").slice(0, 19),
      punchType:
        r.punch_type === "OUT"
          ? "OUT"
          : r.punch_type === "IN"
            ? "IN"
            : "UNKNOWN",
      verifyMode: String(r.verify_mode || "Fingerprint"),
    }));
  },
};

// ============================================================
// COMPANY SETTINGS
// ============================================================

export const settingsRepo = {
  async get() {
    const pool = requirePool();
    const res = await pool.query(
      `SELECT settings_json FROM company_settings WHERE id = 'default'`
    );
    return res.rows[0]?.settings_json ?? null;
  },

  async save(settingsJson: unknown) {
    const pool = requirePool();
    await pool.query(
      `INSERT INTO company_settings (id, settings_json, updated_at)
       VALUES ('default', $1::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET
         settings_json = EXCLUDED.settings_json,
         updated_at = NOW()`,
      [JSON.stringify(settingsJson)]
    );
    return settingsJson;
  },
};
