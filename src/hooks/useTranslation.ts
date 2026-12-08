import { useCallback, useMemo, useState } from "react";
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

interface TranslationErrorState {
  messageEn?: string;
  messageTa?: string;
}

function toErrorState(err: unknown): TranslationErrorState {
  if (err instanceof BackendAPIError) {
    return { messageEn: err.message, messageTa: err.errorTa };
  }
  if (err instanceof Error) {
    return { messageEn: err.message };
  }
  return {};
}

export function useTranslation() {
  const { language, t } = useLanguage();
  const [isTranslating, setIsTranslating] = useState(false);
  const [errorState, setErrorState] = useState<TranslationErrorState | null>(
    null
  );

  const error = useMemo(() => {
    if (!errorState) return null;
    if (language === "ta" && errorState.messageTa) {
      return errorState.messageTa;
    }
    return errorState.messageEn || t.ai.errorFriendly;
  }, [errorState, language, t.ai.errorFriendly]);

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
      setErrorState(null);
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
        setErrorState(toErrorState(err));
        throw err;
      } finally {
        setIsTranslating(false);
      }
    },
    [language]
  );

  const detectLanguage = useCallback(
    async (
      text: string,
      preferredProvider?: AIProviderId
    ): Promise<DetectResult> => {
      setIsTranslating(true);
      setErrorState(null);
      try {
        return await aiClientService.detectLanguage(text, preferredProvider);
      } catch (err) {
        setErrorState(toErrorState(err));
        throw err;
      } finally {
        setIsTranslating(false);
      }
    },
    []
  );

  const simplifyText = useCallback(
    async (params: {
      text: string;
      targetLang?: Language;
      context?: TranslationContextType;
      preferredProvider?: AIProviderId;
    }): Promise<SimplifyResult> => {
      setIsTranslating(true);
      setErrorState(null);
      try {
        return await aiClientService.simplifyText({
          text: params.text,
          targetLang: params.targetLang || language,
          context: params.context || "general",
          preferredProvider: params.preferredProvider,
        });
      } catch (err) {
        setErrorState(toErrorState(err));
        throw err;
      } finally {
        setIsTranslating(false);
      }
    },
    [language]
  );

  const explainMessage = useCallback(
    async (params: {
      message: string;
      targetLang?: Language;
      context?: TranslationContextType;
      preferredProvider?: AIProviderId;
    }): Promise<ExplainResult> => {
      setIsTranslating(true);
      setErrorState(null);
      try {
        return await aiClientService.explainMessage({
          message: params.message,
          targetLang: params.targetLang || language,
          context: params.context || "general",
          preferredProvider: params.preferredProvider,
        });
      } catch (err) {
        setErrorState(toErrorState(err));
        throw err;
      } finally {
        setIsTranslating(false);
      }
    },
    [language]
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
