import { z } from "zod";
// Strict runtime validation schemas for external AI JSON outputs
export const TranslateOutputSchema = z.object({
    translatedText: z.string().trim().min(1).max(4000),
    detectedSourceLang: z.enum(["en", "ta", "mixed"]).default("en"),
});
export const DetectOutputSchema = z.object({
    language: z.enum(["en", "ta", "mixed", "unknown"]),
    confidence: z.number().min(0).max(1),
});
export const SimplifyOutputSchema = z.object({
    simplifiedText: z.string().trim().min(1).max(4000),
});
export const ExplainOutputSchema = z.object({
    explanation: z.string().trim().min(1).max(4000),
    actionSummary: z.string().trim().min(1).max(1000),
});
export function extractJsonObject(rawText) {
    const trimmed = rawText.trim();
    const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) {
        throw new Error("AI response did not contain valid JSON");
    }
    return JSON.parse(candidate.slice(start, end + 1));
}
