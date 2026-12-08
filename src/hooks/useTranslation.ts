import { useCallback, useState } from "react";
import { useLanguage } from "@/hooks/useLanguage";
import {
  aiClientService,
  BackendAPIError,
  type AIProviderId,
  type DetectResult,
  type ExplainResult,
  type SimplifyResult,
  type TranslateResult,
} from "@/services/aiClientService";
import type { Language } from "@/types";
import type { TranslationContextType } from "@/utils/staticTranslationDict";

export function useTranslation() {
  const { language, t } = useLanguage();
  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const translateText = useCallback(
    async (params: {
      text: string;
      sourceLang?: Language | "auto";
      targetLang?: Language;
      context?: TranslationContextType;
      simpleTamil?: boolean;
      preferredProvider?: AIProviderId;
    }): Promise<TranslateResult> => {
      setIsTranslating(true);
      setError(null);
      try {
        return await aiClientService.translate({
          text: params.text,
          sourceLang: params.sourceLang || "auto",
          targetLang: params.targetLang || language,
          context: params.context || "general",
          simpleTamil: params.simpleTamil !== false,
          preferredProvider: params.preferredProvider,
        });
      } catch (err) {
        const msg =
          err instanceof BackendAPIError && language === "ta" && err.errorTa
            ? err.errorTa
            : err instanceof Error
              ? err.message
              : t.ai.errorFriendly;
        setError(msg);
        throw err;
      } finally {
        setIsTranslating(false);
      }
    },
    [language, t.ai.errorFriendly]
  );

  const detectLanguage = useCallback(
    async (
      text: string,
      preferredProvider?: AIProviderId
    ): Promise<DetectResult> => {
      setIsTranslating(true);
      setError(null);
      try {
        return await aiClientService.detectLanguage(text, preferredProvider);
      } catch (err) {
        const msg =
          err instanceof BackendAPIError && language === "ta" && err.errorTa
            ? err.errorTa
            : err instanceof Error
              ? err.message
              : t.ai.errorFriendly;
        setError(msg);
        throw err;
      } finally {
        setIsTranslating(false);
      }
    },
    [language, t.ai.errorFriendly]
  );

  const simplifyText = useCallback(
    async (params: {
      text: string;
      targetLang?: Language;
      context?: TranslationContextType;
      preferredProvider?: AIProviderId;
    }): Promise<SimplifyResult> => {
      setIsTranslating(true);
      setError(null);
      try {
        return await aiClientService.simplifyText({
          text: params.text,
          targetLang: params.targetLang || language,
          context: params.context || "general",
          preferredProvider: params.preferredProvider,
        });
      } catch (err) {
        const msg =
          err instanceof BackendAPIError && language === "ta" && err.errorTa
            ? err.errorTa
            : err instanceof Error
              ? err.message
              : t.ai.errorFriendly;
        setError(msg);
        throw err;
      } finally {
        setIsTranslating(false);
      }
    },
    [language, t.ai.errorFriendly]
  );

  const explainMessage = useCallback(
    async (params: {
      message: string;
      targetLang?: Language;
      context?: TranslationContextType;
      preferredProvider?: AIProviderId;
    }): Promise<ExplainResult> => {
      setIsTranslating(true);
      setError(null);
      try {
        return await aiClientService.explainMessage({
          message: params.message,
          targetLang: params.targetLang || language,
          context: params.context || "general",
          preferredProvider: params.preferredProvider,
        });
      } catch (err) {
        const msg =
          err instanceof BackendAPIError && language === "ta" && err.errorTa
            ? err.errorTa
            : err instanceof Error
              ? err.message
              : t.ai.errorFriendly;
        setError(msg);
        throw err;
      } finally {
        setIsTranslating(false);
      }
    },
    [language, t.ai.errorFriendly]
  );

  const clearLocalCache = useCallback(() => {
    aiClientService.clearLocalCache();
  }, []);

  return {
    t,
    language,
    translateText,
    detectLanguage,
    simplifyText,
    explainMessage,
    isTranslating,
    error,
    clearLocalCache,
  };
}
