import { env, type ProviderId } from "../config/env.js";
import { providerConfigRepo } from "../db/providerConfig.repo.js";
import { translationCacheRepo } from "../db/translationCache.repo.js";
import { aiService, AllProvidersFailedError, type ProviderAttemptError } from "./ai.service.js";
import { restoreSanitizedTokens, sanitizeForAI } from "./prompt.templates.js";
import type {
  DetectedLang,
  SupportedLang,
  TranslationContext,
} from "./providers/aiProvider.interface.js";
import { lookupStaticDictionary } from "./staticDictionary.js";

export interface TranslateResponsePayload {
  translatedText: string;
  detectedSourceLang: SupportedLang | "mixed";
  source: "static_dictionary" | "cache" | "ai" | "static_fallback";
  providerUsed: string;
  model?: string;
  cacheHit: boolean;
  fallbackUsed: boolean;
  attempts?: ProviderAttemptError[];
}

function quickHeuristicDetect(text: string): DetectedLang {
  const hasTamil = /[\u0B80-\u0BFF]/.test(text);
  const hasLatin = /[A-Za-z]/.test(text);
  if (hasTamil && hasLatin) return "mixed";
  if (hasTamil) return "ta";
  if (hasLatin) return "en";
  return "unknown";
}

class TranslationService {
  async translate(params: {
    text: string;
    sourceLang?: SupportedLang | "auto";
    targetLang: SupportedLang;
    context?: TranslationContext;
    simpleTamil?: boolean;
    preferredProvider?: ProviderId;
  }): Promise<TranslateResponsePayload> {
    const cleanText = params.text.trim();
    const context: TranslationContext = params.context || "general";
    const sourceLang = params.sourceLang || "auto";

    // Tier 1: Static Dictionary & Garment Vocabulary (0 API calls)
    const staticHit = lookupStaticDictionary({
      text: cleanText,
      targetLang: params.targetLang,
      context,
    });
    if (staticHit) {
      return {
        translatedText: staticHit,
        detectedSourceLang:
          sourceLang === "auto"
            ? params.targetLang === "ta"
              ? "en"
              : "ta"
            : sourceLang,
        source: "static_dictionary",
        providerUsed: "static_dictionary",
        cacheHit: false,
        fallbackUsed: false,
      };
    }

    // Tier 2: Persistent Translation Cache (PostgreSQL / local fallback)
    const effectiveSourceForKey =
      sourceLang === "auto"
        ? (quickHeuristicDetect(cleanText) === "ta" ? "ta" : "en")
        : sourceLang;

    const cached = await translationCacheRepo.get({
      sourceLang: effectiveSourceForKey,
      targetLang: params.targetLang,
      originalText: cleanText,
      context,
      translationVersion: env.translationVersion,
    });

    if (cached) {
      await providerConfigRepo.logUsage({
        providerId: cached.providerUsed,
        operation: "translate",
        context,
        sourceLang: effectiveSourceForKey,
        targetLang: params.targetLang,
        cacheHit: true,
        success: true,
        latencyMs: 1,
      });

      return {
        translatedText: cached.translatedText,
        detectedSourceLang: effectiveSourceForKey,
        source: "cache",
        providerUsed: cached.providerUsed,
        cacheHit: true,
        fallbackUsed: false,
      };
    }

    // Tier 3: AI Providers with PII masking & automatic fallback chain
    const { sanitizedText, placeholders } = sanitizeForAI(cleanText);

    try {
      const { result, attempts, fallbackUsed } = await aiService.translate(
        {
          text: sanitizedText,
          sourceLang,
          targetLang: params.targetLang,
          context,
          simpleTamil: params.simpleTamil !== false,
        },
        params.preferredProvider
      );

      const finalTranslated = restoreSanitizedTokens(
        result.translatedText,
        placeholders
      );

      await translationCacheRepo.set({
        sourceLang:
          result.detectedSourceLang === "mixed"
            ? effectiveSourceForKey
            : result.detectedSourceLang,
        targetLang: params.targetLang,
        originalText: cleanText,
        translatedText: finalTranslated,
        context,
        providerUsed: result.providerId,
        translationVersion: env.translationVersion,
      });

      return {
        translatedText: finalTranslated,
        detectedSourceLang: result.detectedSourceLang,
        source: "ai",
        providerUsed: result.providerId,
        model: result.model,
        cacheHit: false,
        fallbackUsed,
        attempts: attempts.length > 0 ? attempts : undefined,
      };
    } catch (err) {
      if (err instanceof AllProvidersFailedError) {
        // Final fallback: check static dictionary case-insensitively before failing cleanly
        const fallbackHit = lookupStaticDictionary({
          text: cleanText,
          targetLang: params.targetLang,
          context,
        });
        if (fallbackHit) {
          return {
            translatedText: fallbackHit,
            detectedSourceLang: effectiveSourceForKey,
            source: "static_fallback",
            providerUsed: "static_dictionary",
            cacheHit: false,
            fallbackUsed: true,
            attempts: err.attempts,
          };
        }
      }
      throw err;
    }
  }

  async detectLanguage(params: {
    text: string;
    preferredProvider?: ProviderId;
  }) {
    const cleanText = params.text.trim();
    const { sanitizedText } = sanitizeForAI(cleanText);

    try {
      const { result, fallbackUsed, attempts } = await aiService.detectLanguage(
        { text: sanitizedText },
        params.preferredProvider
      );
      return {
        language: result.language,
        confidence: result.confidence,
        providerUsed: result.providerId,
        model: result.model,
        fallbackUsed,
        attempts,
      };
    } catch (err) {
      // Deterministic Unicode heuristic fallback only when explicitly indicated as heuristic
      const heuristic = quickHeuristicDetect(cleanText);
      if (heuristic !== "unknown") {
        return {
          language: heuristic,
          confidence: 0.75,
          providerUsed: "unicode_heuristic_fallback",
          fallbackUsed: true,
          warning:
            err instanceof Error ? err.message : "AI providers unavailable",
        };
      }
      throw err;
    }
  }

  async simplifyText(params: {
    text: string;
    targetLang: SupportedLang;
    context?: TranslationContext;
    preferredProvider?: ProviderId;
  }) {
    const cleanText = params.text.trim();
    const context = params.context || "general";
    const { sanitizedText, placeholders } = sanitizeForAI(cleanText);

    const { result, fallbackUsed, attempts } = await aiService.simplifyText(
      {
        text: sanitizedText,
        targetLang: params.targetLang,
        context,
      },
      params.preferredProvider
    );

    return {
      simplifiedText: restoreSanitizedTokens(result.simplifiedText, placeholders),
      providerUsed: result.providerId,
      model: result.model,
      fallbackUsed,
      attempts,
    };
  }

  async explainMessage(params: {
    message: string;
    targetLang: SupportedLang;
    context?: TranslationContext;
    preferredProvider?: ProviderId;
  }) {
    const cleanMessage = params.message.trim();
    const context = params.context || "general";
    const { sanitizedText, placeholders } = sanitizeForAI(cleanMessage);

    const { result, fallbackUsed, attempts } = await aiService.explainMessage(
      {
        message: sanitizedText,
        targetLang: params.targetLang,
        context,
      },
      params.preferredProvider
    );

    return {
      explanation: restoreSanitizedTokens(result.explanation, placeholders),
      actionSummary: restoreSanitizedTokens(result.actionSummary, placeholders),
      providerUsed: result.providerId,
      model: result.model,
      fallbackUsed,
      attempts,
    };
  }
}

export const translationService = new TranslationService();
