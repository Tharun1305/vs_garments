import type {
  AttendanceRecord,
  AttendanceSource,
  AttendanceStatus,
  Employee,
  Holiday,
} from "@/types";
import {
  calculateWorkingHours,
  checkIsLate,
  getRelativeDateISO,
  getTodayISO,
} from "@/utils/dateFormatter";
import { calculateShiftWage } from "@/utils/salaryCalculator";

export function generateAttendanceForDate(
  employees: Employee[],
  dateISO: string,
  offset = 0
): AttendanceRecord[] {
  const records: AttendanceRecord[] = [];
  const activeEmployees = employees.filter((e) => e.status === "Active");

  activeEmployees.forEach((emp, idx) => {
    const seed = (idx + 1) * 7 + Math.abs(offset) * 13;
    let status: AttendanceStatus = "Present";
    let checkIn = "08:55";
    let checkOut = "18:05";
    let source: AttendanceSource = idx % 7 === 0 ? "Manual" : "Biometric";
    let notes = "";

    if (offset === 0) {
      if (idx === 4 || idx === 19 || idx === 31 || idx === 47) {
        status = "Absent";
        checkIn = "";
        checkOut = "";
        source = "Manual";
        notes = "Not reported by 10:00 AM";
      } else if (idx === 10 || idx === 25 || idx === 41) {
        status = "Paid Leave";
        checkIn = "";
        checkOut = "";
        source = "Manual";
        notes = "Approved leave";
      } else if (idx === 52) {
        status = "Unpaid Leave";
        checkIn = "";
        checkOut = "";
        source = "Manual";
        notes = "Personal leave";
      } else if (idx === 8 || idx === 28) {
        status = "Half Day";
        checkIn = "09:00";
        checkOut = "13:30";
        source = "Biometric";
        notes = "Morning half shift";
      } else if (idx === 17 || idx === 33) {
        // Missing evening biometric check-out punch alerts
        status = "Present";
        checkIn = "08:52";
        checkOut = "";
        source = "Biometric";
        notes = "Missing biometric check-out punch";
      } else if (idx === 14 || idx === 38) {
        // Evening shift only (Shift 2: <= 5:30 PM in & >= 8:30 PM out => ₹130)
        checkIn = idx === 14 ? "17:25" : "17:30";
        checkOut = idx === 14 ? "20:45" : "21:00";
        source = "Biometric";
        notes = "Evening shift";
      } else if (idx === 1 || idx % 6 === 0) {
        // Both shifts completed (Shift 1 + Shift 2 => ₹550)
        checkIn = idx === 1 ? "09:00" : "08:45";
        checkOut = "20:35";
        source = "Biometric";
        notes = "Day + Evening shift";
      } else if (idx === 11 || idx === 22) {
        checkIn = "09:22";
        checkOut = "18:10";
        source = "Biometric";
      } else {
        // Day shift only (Shift 1: <= 9:00 AM in & >= 5:30 PM out => ₹420)
        const minOffset = seed % 14;
        checkIn = `08:${String(45 + minOffset).padStart(2, "0")}`;
        checkOut = `17:${String(35 + (seed % 25)).padStart(2, "0")}`;
      }
    } else {
      if (seed % 23 === 0) {
        status = "Absent";
        checkIn = "";
        checkOut = "";
        source = "Manual";
      } else if (seed % 29 === 0) {
        status = "Paid Leave";
        checkIn = "";
        checkOut = "";
        source = "Manual";
      } else if (seed % 19 === 0) {
        status = "Half Day";
        checkIn = "09:00";
        checkOut = "13:30";
      } else if (seed % 11 === 0) {
        // Evening shift only (₹130)
        checkIn = "17:25";
        checkOut = "20:45";
      } else if (seed % 5 === 0) {
        // Both shifts (₹550)
        checkIn = "08:50";
        checkOut = "20:35";
      } else {
        // Morning shift (₹420)
        checkIn = "08:48";
        checkOut = "18:05";
      }
    }

    const { workingHours, overtimeHours } = calculateWorkingHours(
      checkIn,
      checkOut,
      8
    );
    const { isLate, lateMinutes } =
      status === "Present" || status === "Half Day"
        ? checkIsLate(checkIn, "09:00")
        : { isLate: false, lateMinutes: 0 };
    const wage = calculateShiftWage(checkIn, checkOut, status);

    records.push({
      id: `ATT-${dateISO}-${emp.id}`,
      employeeId: emp.id,
      date: dateISO,
      checkIn,
      checkOut,
      workingHours,
      overtimeHours,
      status,
      source,
      isLate,
      lateMinutes,
      notes,
      ...wage,
      correctedByAdmin: false,
    });
  });

  return records;
}

export function generateInitialAttendance(
  employees: Employee[]
): AttendanceRecord[] {
  const records: AttendanceRecord[] = [];

  // Generate 14 days back up to today (skipping Sundays)
  for (let offset = -14; offset <= 0; offset++) {
    const dateISO = getRelativeDateISO(offset);
    const dayOfWeek = new Date(dateISO).getDay();
    if (dayOfWeek === 0 && offset !== 0) continue;
    records.push(...generateAttendanceForDate(employees, dateISO, offset));
  }

  return records;
}

export function getInitialHolidays(): Holiday[] {
  const today = getTodayISO();
  const year = Number(today.slice(0, 4));
  return [
    {
      id: "HOL-1",
      name: "Christmas Day",
      nameTa: "கிறிஸ்துமஸ்",
      date: `${year}-12-25`,
      type: "Public",
    },
    {
      id: "HOL-2",
      name: "New Year's Day",
      nameTa: "ஆங்கிலப் புத்தாண்டு",
      date: `${year + 1}-01-01`,
      type: "Public",
    },
    {
      id: "HOL-3",
      name: "Thai Pongal",
      nameTa: "தைப் பொங்கல்",
      date: `${year + 1}-01-14`,
      type: "Public",
    },
    {
      id: "HOL-4",
      name: "Mattu Pongal / Thiruvalluvar Day",
      nameTa: "மாட்டுப் பொங்கல் / திருவள்ளுவர் தினம்",
      date: `${year + 1}-01-15`,
      type: "Public",
    },
    {
      id: "HOL-5",
      name: "Republic Day",
      nameTa: "குடியரசு தினம்",
      date: `${year + 1}-01-26`,
      type: "Public",
    },
  ];
}

