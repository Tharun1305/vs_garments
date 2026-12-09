import type { Language } from "@/types";

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getRelativeDateISO(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseISODateLocal(dateISO: string): Date {
  const [y, m, d] = dateISO.slice(0, 10).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getMondayOfWeekISO(dateISO: string): string {
  const dt = parseISODateLocal(dateISO);
  const day = dt.getDay(); // 0 (Sun) .. 6 (Sat)
  const diffToMon = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMon);
  return formatLocalDateISO(dt);
}

export function getSundayOfWeekISO(dateISO: string): string {
  const mon = parseISODateLocal(getMondayOfWeekISO(dateISO));
  mon.setDate(mon.getDate() + 6);
  return formatLocalDateISO(mon);
}

export function getWeekDatesISO(weekStartMondayISO: string): string[] {
  const mon = parseISODateLocal(weekStartMondayISO);
  const result: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    result.push(formatLocalDateISO(d));
  }
  return result;
}

/**
 * Formats YYYY-MM-DD into DD-MM-YYYY per Indian business standard.
 */
export function formatDateDDMMYYYY(isoDate?: string): string {
  if (!isoDate) return "-";
  const clean = isoDate.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}-${m}-${y}`;
}

export function formatDateTimeDDMMYYYY(isoTimestamp?: string): string {
  if (!isoTimestamp) return "-";
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    if (isoTimestamp.includes(" ")) {
      const [dPart, tPart] = isoTimestamp.split(" ");
      return `${formatDateDDMMYYYY(dPart)} ${tPart.slice(0, 5)}`;
    }
    return isoTimestamp;
  }
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const y = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${d}-${m}-${y} ${hh}:${mm}`;
}

export function formatCurrencyINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function calculateDaysInclusive(fromDate: string, toDate: string): number {
  const start = new Date(fromDate);
  const end = new Date(toDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

export function calculateWorkingHours(
  checkIn: string,
  checkOut: string,
  standardHours = 8
): { workingHours: number; overtimeHours: number } {
  if (!checkIn || !checkOut) {
    return { workingHours: 0, overtimeHours: 0 };
  }
  const [inH, inM] = checkIn.split(":").map(Number);
  const [outH, outM] = checkOut.split(":").map(Number);
  if (
    Number.isNaN(inH) ||
    Number.isNaN(inM) ||
    Number.isNaN(outH) ||
    Number.isNaN(outM)
  ) {
    return { workingHours: 0, overtimeHours: 0 };
  }
  const startMinutes = inH * 60 + inM;
  const endMinutes = outH * 60 + outM;
  const diffMinutes = Math.max(0, endMinutes - startMinutes);
  // Subtract 1 hour lunch break when worked >= 6 hours
  const netMinutes = diffMinutes >= 360 ? diffMinutes - 60 : diffMinutes;
  const hours = Math.round((netMinutes / 60) * 10) / 10;
  const overtime = Math.max(0, Math.round((hours - standardHours) * 10) / 10);
  return { workingHours: hours, overtimeHours: overtime };
}

export function checkIsLate(
  checkIn: string,
  lateCutoffTime = "09:15"
): { isLate: boolean; lateMinutes: number } {
  if (!checkIn) return { isLate: false, lateMinutes: 0 };
  const [inH, inM] = checkIn.split(":").map(Number);
  const [cutH, cutM] = lateCutoffTime.split(":").map(Number);
  if (Number.isNaN(inH) || Number.isNaN(cutH)) {
    return { isLate: false, lateMinutes: 0 };
  }
  const inTotal = inH * 60 + inM;
  const cutTotal = cutH * 60 + cutM;
  if (inTotal > cutTotal) {
    return { isLate: true, lateMinutes: inTotal - cutTotal };
  }
  return { isLate: false, lateMinutes: 0 };
}

const MONTHS_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MONTHS_TA = [
  "ஜனவரி",
  "பிப்ரவரி",
  "மார்ச்",
  "ஏப்ரல்",
  "மே",
  "ஜூன்",
  "ஜூலை",
  "ஆகஸ்ட்",
  "செப்டம்பர்",
  "அக்டோபர்",
  "நவம்பர்",
  "டிசம்பர்",
];

export function getMonthName(month: number, lang: Language): string {
  const index = Math.max(0, Math.min(11, month - 1));
  return lang === "ta" ? MONTHS_TA[index] : MONTHS_EN[index];
}

export function getMonthOptions(lang: Language) {
  return Array.from({ length: 12 }, (_, idx) => ({
    value: idx + 1,
    label: lang === "ta" ? MONTHS_TA[idx] : MONTHS_EN[idx],
  }));
}

