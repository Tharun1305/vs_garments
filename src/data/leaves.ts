import type { LeaveRequest } from "@/types";
import { getTodayISO } from "@/utils/dateFormatter";

function offsetISO(baseISO: string, deltaDays: number): string {
  const [y, m, d] = baseISO.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function getInitialLeaveRequests(): LeaveRequest[] {
  const today = getTodayISO();

  return [
    {
      id: "LEV-2026-001",
      employeeId: "VSG007",
      employeeName: "Roshini",
      department: "Stitching",
      leaveType: "Casual Leave",
      fromDate: offsetISO(today, 1),
      toDate: offsetISO(today, 2),
      days: 2,
      reason: "Family temple festival in Avinashi",
      status: "Pending",
      appliedAt: offsetISO(today, -1),
    },
    {
      id: "LEV-2026-002",
      employeeId: "VSG014",
      employeeName: "Bindhu",
      department: "Stitching",
      leaveType: "Sick Leave",
      fromDate: today,
      toDate: today,
      days: 1,
      reason: "Seasonal fever and doctor visit",
      status: "Pending",
      appliedAt: today,
    },
    {
      id: "LEV-2026-003",
      employeeId: "VSG037",
      employeeName: "Pooja",
      department: "Quality Control",
      leaveType: "Emergency Leave",
      fromDate: offsetISO(today, 2),
      toDate: offsetISO(today, 2),
      days: 1,
      reason: "Urgent bank & Aadhaar verification work",
      status: "Pending",
      appliedAt: offsetISO(today, -1),
    },
    {
      id: "LEV-2026-004",
      employeeId: "VSG046",
      employeeName: "Prema",
      department: "Finishing",
      leaveType: "Earned Leave",
      fromDate: offsetISO(today, -5),
      toDate: offsetISO(today, -4),
      days: 2,
      reason: "Outstation relative wedding",
      status: "Approved",
      appliedAt: offsetISO(today, -8),
      reviewedAt: offsetISO(today, -7),
      reviewNote: "Approved by Line Supervisor & HR",
    },
    {
      id: "LEV-2026-005",
      employeeId: "VSG058",
      employeeName: "Kamalesh",
      department: "Cutting",
      leaveType: "Unpaid Leave",
      fromDate: offsetISO(today, -10),
      toDate: offsetISO(today, -9),
      days: 2,
      reason: "Personal hometown travel",
      status: "Rejected",
      appliedAt: offsetISO(today, -12),
      reviewedAt: offsetISO(today, -11),
      reviewNote: "Urgent export shipment deadline in Cutting section",
    },
  ];
}
