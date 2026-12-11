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
import {
  calculateShiftWage,
  getSingleShiftFixedWage,
} from "@/utils/salaryCalculator";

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
        // Late check-in (does not satisfy <= 9:00 AM rule -> Pending Verification)
        checkIn = idx === 14 ? "09:18" : "09:25";
        checkOut = idx === 14 ? "18:10" : "18:30";
        source = "Biometric";
        notes = "Late check-in pending admin verification";
      } else if (idx === 1 || idx % 6 === 0) {
        // Full Day (>= 8:30 PM out => ₹550)
        checkIn = idx === 1 ? "09:00" : "08:45";
        checkOut = "20:35";
        source = "Biometric";
        notes = "Full Day";
      } else if (idx === 11 || idx === 22) {
        checkIn = "09:22";
        checkOut = "18:10";
        source = "Biometric";
        notes = "Late check-in pending verification";
      } else {
        // Day Shift (<= 9:00 AM in & 5:30 PM - 8:29 PM out => ₹420)
        const minOffset = seed % 14;
        checkIn = `08:${String(45 + minOffset).padStart(2, "0")}`;
        checkOut = `17:${String(35 + (seed % 25)).padStart(2, "0")}`;
      }
    } else {
      const dayOfWeek = new Date(dateISO).getDay();
      if (dayOfWeek === 0) {
        // Sunday work: selected staff work Sunday, others are off (₹0)
        if (idx % 4 === 0) {
          checkIn = "08:50";
          checkOut = idx % 8 === 0 ? "20:35" : "18:05";
          notes = "Sunday shift";
        } else {
          status = "Absent";
          checkIn = "";
          checkOut = "";
          source = "Manual";
          notes = "Weekly off";
        }
      } else if (seed % 23 === 0) {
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
        // Pending verification (late arrival)
        checkIn = "09:20";
        checkOut = "18:15";
      } else if (seed % 5 === 0) {
        // Full Day (₹550)
        checkIn = "08:50";
        checkOut = "20:35";
      } else {
        // Day Shift (₹420)
        checkIn = "08:48";
        checkOut = "18:05";
      }

      if (getSingleShiftFixedWage(emp.id) !== null && checkOut) {
        // Single-shift fixed wage employees (09:00 AM - 08:30 PM)
        checkIn = "08:50";
        checkOut = "20:35";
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
    const wage = calculateShiftWage(checkIn, checkOut, status, undefined, {
      employeeId: emp.id,
    });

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

  // Generate 14 days back up to today (including Sunday work)
  for (let offset = -14; offset <= 0; offset++) {
    const dateISO = getRelativeDateISO(offset);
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

