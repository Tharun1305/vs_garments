import type { AppSettings } from "@/types";

export const DEFAULT_SETTINGS: AppSettings = {
  company: {
    name: "VS GARMENTS",
    nameTa: "விஎஸ் கார்மெண்ட்ஸ்",
    logo: "",
    address: "No. 48, Avinashi Apparel Park, Tiruppur, Tamil Nadu - 641603",
    phone: "+91 421 247 8910",
  },
  employee: {
    departments: [
      "Cutting",
      "Stitching",
      "Finishing",
      "Quality Control",
      "Packing",
      "Warehouse",
      "Administration",
    ],
    designations: [
      "Tailor / Sewing Operator",
      "Senior Tailor",
      "Cutting Master",
      "Cutting Helper",
      "Quality Checker",
      "Ironing & Finishing",
      "Packing Staff",
      "Warehouse Helper",
      "Line Supervisor",
      "Admin / HR Staff",
    ],
  },
  working: {
    startTime: "09:00",
    endTime: "18:00",
    workingDaysPerMonth: 26,
    weeklyHolidays: ["Sunday"],
    shifts: [
      {
        id: "SHIFT-1",
        name: "General Shift (09:00 - 18:00)",
        startTime: "09:00",
        endTime: "18:00",
      },
      {
        id: "SHIFT-2",
        name: "Morning Shift (06:00 - 14:30)",
        startTime: "06:00",
        endTime: "14:30",
      },
    ],
  },
  attendance: {
    graceMinutes: 15,
    lateCutoffTime: "09:15",
    halfDayHours: 4,
    minOvertimeMinutes: 30,
    standardDailyHours: 8,
  },
  salary: {
    basicSalaryPercent: 60,
    overtimeMultiplier: 1.5,
    defaultBonus: 0,
    pfPercent: 0,
    esiPercent: 0,
  },
  app: {
    adminName: "Senthil Kumar",
    adminRole: "HR & Factory Admin",
    adminEmail: "hr@vsgarments.in",
    adminPhone: "9842211223",
  },
};

