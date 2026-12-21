import type { Language } from "@/types";

function getIstParts(date: Date): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  const hr = get("hour");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: hr === "24" ? "00" : hr,
    minute: get("minute"),
  };
}

export function getTodayISO(): string {
  const p = getIstParts(new Date());
  return `${p.year}-${p.month}-${p.day}`;
}

export function getRelativeDateISO(offsetDays: number): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  const p = getIstParts(date);
  return `${p.year}-${p.month}-${p.day}`;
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
  // Plain wall-clock "YYYY-MM-DD HH:mm(:ss)" without offset is already IST
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(isoTimestamp.trim())) {
    const [dPart, tPart] = isoTimestamp.trim().split(/\s+/);
    return `${formatDateDDMMYYYY(dPart)} ${tPart.slice(0, 5)}`;
  }
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return isoTimestamp;
  }
  const p = getIstParts(date);
  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}`;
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

