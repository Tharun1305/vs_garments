import type {
  AIDetectInput,
  AIExplainInput,
  AISimplifyInput,
  AITranslateInput,
  TranslationContext,
} from "./providers/aiProvider.interface.js";

export const TRANSLATION_SYSTEM_PROMPT = `You are a professional Tamil and English language assistant for VS GARMENTS, a garment manufacturing company in India.

Your task is to translate HRMS interface content accurately between Tamil and English.

Rules:

1. Use simple, natural, everyday Tamil.
2. Avoid difficult literary Tamil.
3. Preserve the original meaning.
4. Understand garment manufacturing and HR terminology.
5. Keep employee IDs, numbers, dates and currency unchanged.
6. Never translate database field names or system identifiers.
7. Maintain consistent terminology.
8. Return only the requested translated content in the required structured format.
9. Never invent employee information or HR records.
10. Do not modify salary amounts, attendance values or payroll calculations.

The target audience includes administrators with basic computer knowledge.`;

export const GARMENT_GLOSSARY_RULES = `Garment Manufacturing & HRMS Consistent Terminology:
- Cutting -> கட்டிங் (வெட்டுதல்)
- Stitching -> தையல் பிரிவு
- Finishing -> பினிஷிங்
- Packing -> பேக்கிங்
- Quality Control -> தரக் கட்டுப்பாடு
- Production -> உற்பத்தி
- Employee -> பணியாளர்
- Attendance -> வருகைப் பதிவு / வருகை
- Present (in attendance context) -> வருகை
- Absent (in attendance context) -> வரவில்லை
- Half Day -> அரை நாள்
- Overtime -> கூடுதல் நேரம்
- Salary -> சம்பளம்
- Advance -> சம்பள முன்பணம் / முன்பணம்
- Deduction -> பிடித்தம்
- Leave -> விடுப்பு
- Payroll -> சம்பள மேலாண்மை / சம்பளம்
- Biometric Device -> பயோமெட்ரிக் கருவி`;

const CONTEXT_GUIDANCE: Record<TranslationContext, string> = {
  attendance:
    "Context: Factory Attendance Management. Use 'வருகை' for Present, 'வரவில்லை' for Absent, 'அரை நாள்' for Half Day, and simple shift/check-in terms.",
  payroll:
    "Context: Factory Payroll & Salary. Keep all ₹ currency amounts, numbers, and formulas strictly untouched. Use 'சம்பளம்', 'கூடுதல் நேரம்', 'முன்பணம்', 'பிடித்தம்'.",
  employee_management:
    "Context: Employee Management. Keep VSGxxx IDs intact. Use clear worker/department terms like 'பணியாளர்', 'துறை', 'பதவி'.",
  leave_management:
    "Context: Leave Requests & Approvals. Use polite everyday Tamil like 'விடுப்பு கோரிக்கை', 'ஏற்றுக்கொள்ளப்பட்டது', 'நிராகரிக்கப்பட்டது'.",
  reports:
    "Context: HR & Attendance Reports. Keep headings concise and scannable.",
  biometric_devices:
    "Context: ESSL Biometric Attendance Terminals. Keep IP addresses, Device IDs, and ESSL model names unchanged.",
  general:
    "Context: General VS GARMENTS HRMS office communication. Keep tone polite, simple, and non-technical.",
};

export interface SanitizedPayload {
  sanitizedText: string;
  placeholders: Record<string, string>;
}

/**
 * Strips unnecessary personal identifiers (10-digit Indian phone numbers,
 * biometric IDs) before sending text to external AI providers, restoring them locally.
 */
export function sanitizeForAI(rawText: string): SanitizedPayload {
  const placeholders: Record<string, string> = {};
  let index = 0;

  let sanitizedText = rawText.replace(
    /(?:\+91[\s-]?)?[6-9]\d{9}\b/g,
    (match) => {
      const token = `[[PHONE_${++index}]]`;
      placeholders[token] = match;
      return token;
    }
  );

  sanitizedText = sanitizedText.replace(/\bBIO-\d+\b/gi, (match) => {
    const token = `[[BIO_${++index}]]`;
    placeholders[token] = match;
    return token;
  });

  return { sanitizedText, placeholders };
}

export function restoreSanitizedTokens(
  text: string,
  placeholders: Record<string, string>
): string {
  return Object.entries(placeholders).reduce(
    (acc, [token, original]) => acc.replaceAll(token, original),
    text
  );
}

export function buildTranslatePrompt(input: AITranslateInput): string {
  const targetName =
    input.targetLang === "ta"
      ? "Simple Everyday Tamil (தமிழ்)"
      : "Simple Clear English";
  const sourceHint =
    input.sourceLang === "auto"
      ? "Auto-detect whether input is English, Tamil, or mixed"
      : input.sourceLang === "ta"
        ? "Tamil"
        : "English";

  return `${GARMENT_GLOSSARY_RULES}

${CONTEXT_GUIDANCE[input.context]}

Task: Translate the text below from ${sourceHint} to ${targetName}.
${input.simpleTamil !== false && input.targetLang === "ta" ? "Ensure Simple Tamil Mode: use everyday spoken/office Tamil, never literary or poetic words." : ""}
Keep any [[PHONE_n]] or [[BIO_n]] tokens, VSGxxx IDs, dates, and numbers exact.

Return ONLY strict JSON with shape:
{"translatedText":"...","detectedSourceLang":"en"|"ta"|"mixed"}

Text:
"""
${input.text}
"""`;
}

export function buildDetectLanguagePrompt(input: AIDetectInput): string {
  return `Detect whether the following text is English ("en"), Tamil ("ta"), mixed Tamil/English ("mixed"), or unknown ("unknown").
Return ONLY strict JSON with shape:
{"language":"en"|"ta"|"mixed"|"unknown","confidence":0.95}

Text:
"""
${input.text}
"""`;
}

export function buildSimplifyPrompt(input: AISimplifyInput): string {
  const langLabel =
    input.targetLang === "ta"
      ? "very simple, everyday Tamil that a factory worker with basic schooling can read easily"
      : "very simple, plain English with short words";

  return `${GARMENT_GLOSSARY_RULES}

${CONTEXT_GUIDANCE[input.context]}

Task: Rewrite and simplify the following HRMS message into ${langLabel}.
Keep numbers, dates, IDs, and ₹ amounts unchanged. Do not invent any facts.

Return ONLY strict JSON with shape:
{"simplifiedText":"..."}

Message:
"""
${input.text}
"""`;
}

export function buildExplainPrompt(input: AIExplainInput): string {
  const langLabel =
    input.targetLang === "ta"
      ? "Simple Everyday Tamil (தமிழ்)"
      : "Simple Clear English";

  return `${GARMENT_GLOSSARY_RULES}

${CONTEXT_GUIDANCE[input.context]}

Task: Explain what the following HRMS message or notification means in ${langLabel} for an administrator or worker with basic computer knowledge.
Also provide a short 1-sentence actionSummary describing what the user should do next (if anything).
Never invent salary amounts, attendance counts, or employee records.

Return ONLY strict JSON with shape:
{"explanation":"...","actionSummary":"..."}

Message:
"""
${input.message}
"""`;
}
