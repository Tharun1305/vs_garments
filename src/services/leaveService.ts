import { getInitialLeaveRequests } from "@/data/leaves";
import { syncMutation } from "@/services/apiClient";
import { attendanceService } from "@/services/attendanceService";
import { employeeService } from "@/services/employeeService";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type { LeaveRequest, LeaveStatus, LeaveType } from "@/types";
import { getTodayISO } from "@/utils/dateFormatter";

function calculateDaysInclusive(fromDate: string, toDate: string): number {
  const from = new Date(fromDate);
  const to = new Date(toDate);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 1;
  const diff = Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

function enumerateDates(fromDate: string, toDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(fromDate);
  const end = new Date(toDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];
  const cursor = new Date(start);
  while (cursor <= end && dates.length < 31) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, "0");
    const d = String(cursor.getDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

export const leaveService = {
  getAll(): LeaveRequest[] {
    return storageService.get<LeaveRequest[]>(
      STORAGE_KEYS.LEAVES,
      getInitialLeaveRequests
    );
  },

  getPendingCount(): number {
    return this.getAll().filter((l) => l.status === "Pending").length;
  },

  create(input: {
    employeeId: string;
    leaveType: LeaveType;
    fromDate: string;
    toDate: string;
    reason: string;
  }): LeaveRequest {
    const emp = employeeService.getById(input.employeeId);
    if (!emp) {
      throw new Error("Employee not found");
    }

    const days = calculateDaysInclusive(input.fromDate, input.toDate);
    const all = this.getAll();
    const newReq: LeaveRequest = {
      id: `LEV-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      department: emp.shift || "Production",
      leaveType: input.leaveType,
      fromDate: input.fromDate,
      toDate: input.toDate,
      days,
      reason: input.reason.trim(),
      status: "Pending",
      appliedAt: getTodayISO(),
    };

    storageService.set(STORAGE_KEYS.LEAVES, [newReq, ...all]);
    syncMutation("/leaves", {
      method: "POST",
      body: JSON.stringify({
        id: newReq.id,
        employeeId: newReq.employeeId,
        leaveType: newReq.leaveType,
        fromDate: newReq.fromDate,
        toDate: newReq.toDate,
        reason: newReq.reason,
      }),
    });
    return newReq;
  },

  review(
    id: string,
    decision: Extract<LeaveStatus, "Approved" | "Rejected">,
    reviewNote?: string
  ): LeaveRequest | null {
    const all = this.getAll();
    const index = all.findIndex((item) => item.id === id);
    if (index === -1) return null;

    const current = all[index];
    const updated: LeaveRequest = {
      ...current,
      status: decision,
      reviewedAt: getTodayISO(),
      reviewNote: reviewNote?.trim() || current.reviewNote || "",
    };

    const next = [...all];
    next[index] = updated;
    storageService.set(STORAGE_KEYS.LEAVES, next);
    syncMutation(`/leaves/${encodeURIComponent(id)}/review`, {
      method: "POST",
      body: JSON.stringify({ decision, reviewNote }),
    });

    if (decision === "Approved") {
      const emp = employeeService.getById(current.employeeId);
      if (emp) {
        const balance = { ...emp.leaveBalance };
        if (current.leaveType === "Casual Leave") {
          balance.casual = Math.max(0, balance.casual - current.days);
        } else if (current.leaveType === "Sick Leave") {
          balance.sick = Math.max(0, balance.sick - current.days);
        } else if (current.leaveType === "Earned Leave") {
          balance.earned = Math.max(0, balance.earned - current.days);
        }
        employeeService.update(emp.id, { leaveBalance: balance });
      }

      const dates = enumerateDates(current.fromDate, current.toDate);
      const attStatus =
        current.leaveType === "Unpaid Leave" ? "Unpaid Leave" : "Paid Leave";
      for (const date of dates) {
        attendanceService.upsertRecord({
          employeeId: current.employeeId,
          date,
          status: attStatus,
          source: "Manual",
          notes: `${current.leaveType}: ${current.reason}`,
        });
      }
    }

    return updated;
  },

  reset(): void {
    storageService.remove(STORAGE_KEYS.LEAVES);
    this.getAll();
  },
};
