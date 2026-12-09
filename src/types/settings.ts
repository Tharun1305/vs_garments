import type { ShiftWageRules } from "./attendance";
import type { ShiftConfig } from "./common";

export interface AppSettings {
  company: {
    name: string;
    nameTa: string;
    logo: string;
    address: string;
    phone: string;
  };
  working: {
    startTime: string;
    endTime: string;
    workingDaysPerMonth: number;
    weeklyHolidays: string[];
    shifts: ShiftConfig[];
  };
  attendance: {
    graceMinutes: number;
    lateCutoffTime: string;
    halfDayHours: number;
    minOvertimeMinutes: number;
    standardDailyHours: number;
  };
  salary: {
    basicSalaryPercent: number;
    overtimeMultiplier: number;
    defaultBonus: number;
    pfPercent: number;
    esiPercent: number;
    shiftWageRules: ShiftWageRules;
  };
  app: {
    adminName: string;
    adminRole: string;
    adminEmail: string;
    adminPhone: string;
  };
}
