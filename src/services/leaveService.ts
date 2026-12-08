import { generateInitialLeaveRequests } from "@/data/leave";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type { LeaveRequest, LeaveStatus, LeaveType } from "@/types";
import { calculateDaysInclusive, getTodayISO } from "@/utils/dateFormatter";

export const leaveService = {
  getAll(): LeaveRequest[] {
    return storageService
      .get<LeaveRequest[]>(STORAGE_KEYS.LEAVES, generateInitialLeaveRequests)
      .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
  },

  create(input: {
    employeeId: string;
    leaveType: LeaveType;
    fromDate: string;
    toDate: string;
    reason: string;
  }): LeaveRequest {
    const employee = employeeService.getById(input.employeeId);
    if (!employee) throw new Error("EMPLOYEE_NOT_FOUND");

    const days = calculateDaysInclusive(input.fromDate, input.toDate);
    const created: LeaveRequest = {
      id: `LEV-${Date.now().toString().slice(-5)}`,
      employeeId: employee.id,
      employeeName: employee.fullName,
      department: employee.department,
      leaveType: input.leaveType,
      fromDate: input.fromDate,
      toDate: input.toDate,
      days,
      reason: input.reason,
      status: "Pending",
      appliedAt: getTodayISO(),
    };

    const all = this.getAll();
    storageService.set(STORAGE_KEYS.LEAVES, [created, ...all]);
    return created;
  },

  updateStatus(
    id: string,
    status: Exclude<LeaveStatus, "Pending">,
    reviewNote?: string
  ): LeaveRequest {
    const all = this.getAll();
    const target = all.find((l) => l.id === id);
    if (!target) throw new Error("LEAVE_NOT_FOUND");

    const updated: LeaveRequest = {
      ...target,
      status,
      reviewedAt: getTodayISO(),
      reviewNote: reviewNote || "",
    };

    const next = all.map((l) => (l.id === id ? updated : l));
    storageService.set(STORAGE_KEYS.LEAVES, next);

    // When approved, update employee leave balance and mark attendance if applicable
    if (status === "Approved") {
      const emp = employeeService.getById(target.employeeId);
      if (emp) {
        const balance = { ...emp.leaveBalance };
        if (target.leaveType === "Casual Leave") {
          balance.casual = Math.max(0, balance.casual - target.days);
        } else if (target.leaveType === "Sick Leave") {
          balance.sick = Math.max(0, balance.sick - target.days);
        } else if (target.leaveType === "Earned Leave") {
          balance.earned = Math.max(0, balance.earned - target.days);
        }
        employeeService.update(emp.id, { leaveBalance: balance });
      }

      // Sync leave status to attendance for each requested date
      const start = new Date(target.fromDate);
      for (let i = 0; i < target.days; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        const dateISO = `${y}-${m}-${day}`;
        attendanceService.upsertRecord({
          employeeId: target.employeeId,
          date: dateISO,
          status:
            target.leaveType === "Unpaid Leave" ? "Unpaid Leave" : "Paid Leave",
          source: "Manual",
          notes: `${target.leaveType}: ${target.reason}`,
        });
      }
    }

    return updated;
  },

  reset(): void {
    storageService.set(STORAGE_KEYS.LEAVES, generateInitialLeaveRequests());
  },
};

