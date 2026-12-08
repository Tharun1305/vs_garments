import type {
  SupportedLang,
  TranslationContext,
} from "./providers/aiProvider.interface.js";

interface GlossaryItem {
  en: string;
  ta: string;
  contexts?: TranslationContext[];
}

/**
 * Centralized Garment Manufacturing & HRMS Static Dictionary.
 * Used as Tier 1 (0-latency, 0-token) resolution for standard HRMS labels
 * and as deterministic fallback when all AI providers are unavailable.
 */
const GLOSSARY: GlossaryItem[] = [
  { en: "dashboard", ta: "முகப்பு" },
  { en: "overview", ta: "முகப்பு" },
  { en: "employees", ta: "பணியாளர்கள்" },
  { en: "employee", ta: "பணியாளர்" },
  { en: "attendance", ta: "வருகைப் பதிவு" },
  { en: "employee attendance", ta: "பணியாளர் வருகை" },
  { en: "payroll", ta: "சம்பள மேலாண்மை" },
  { en: "salary", ta: "சம்பளம்" },
  { en: "leave", ta: "விடுப்பு" },
  { en: "leave management", ta: "விடுப்பு மேலாண்மை" },
  { en: "reports", ta: "அறிக்கைகள்" },
  { en: "settings", ta: "அமைப்புகள்" },
  { en: "biometric devices", ta: "பயோமெட்ரிக் கருவிகள்" },
  { en: "cutting", ta: "கட்டிங் (வெட்டுதல்)" },
  { en: "stitching", ta: "தையல் பிரிவு" },
  { en: "finishing", ta: "பினிஷிங்" },
  { en: "packing", ta: "பேக்கிங்" },
  { en: "quality control", ta: "தரக் கட்டுப்பாடு" },
  { en: "production", ta: "உற்பத்தி" },
  { en: "overtime", ta: "கூடுதல் நேரம்" },
  { en: "advance", ta: "சம்பள முன்பணம்" },
  { en: "advance salary", ta: "சம்பள முன்பணம்" },
  { en: "deduction", ta: "பிடித்தம்" },
  { en: "deductions", ta: "பிடித்தங்கள்" },
  { en: "present", ta: "வருகை", contexts: ["attendance"] },
  { en: "present", ta: "வருகை" },
  { en: "absent", ta: "வரவில்லை" },
  { en: "half day", ta: "அரை நாள்" },
  { en: "paid leave", ta: "சம்பள விடுப்பு" },
  { en: "unpaid leave", ta: "சம்பளமில்லா விடுப்பு" },
  { en: "approve", ta: "ஒப்புதல் அளி" },
  { en: "reject", ta: "நிராகரி" },
  { en: "save", ta: "சேமிக்க" },
  { en: "cancel", ta: "ரத்து செய்" },
  { en: "search", ta: "தேடுக" },
  { en: "edit", ta: "திருத்து" },
  { en: "delete", ta: "நீக்கு" },
  { en: "add employee", ta: "பணியாளரைச் சேர்க்க" },
  {
    en: "your leave request has been approved.",
    ta: "உங்கள் விடுப்பு கோரிக்கை ஏற்றுக்கொள்ளப்பட்டது.",
  },
  {
    en: "your leave request has been approved",
    ta: "உங்கள் விடுப்பு கோரிக்கை ஏற்றுக்கொள்ளப்பட்டது",
  },
  {
    en: "your leave request has been rejected.",
    ta: "உங்கள் விடுப்பு கோரிக்கை நிராகரிக்கப்பட்டது.",
  },
];

export function lookupStaticDictionary(params: {
  text: string;
  targetLang: SupportedLang;
  context: TranslationContext;
}): string | null {
  const normalized = params.text.trim().toLowerCase();
  if (!normalized) return null;

  // Prefer context-specific entry first
  for (const item of GLOSSARY) {
    if (item.contexts && !item.contexts.includes(params.context)) continue;
    if (params.targetLang === "ta" && item.en === normalized) {
      return item.ta;
    }
    if (params.targetLang === "en" && item.ta.toLowerCase() === normalized) {
      return item.en.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }

  for (const item of GLOSSARY) {
    if (params.targetLang === "ta" && item.en === normalized) {
      return item.ta;
    }
    if (params.targetLang === "en" && item.ta.toLowerCase() === normalized) {
      return item.en.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }

  return null;
}

export function getGarmentGlossary() {
  return GLOSSARY.slice(0, 26);
}
