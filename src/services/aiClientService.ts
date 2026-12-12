import { API_CONFIG } from "@/services/apiClient";
import type { Language } from "@/types";
import {
  lookupFrontendStaticDictionary,
  type TranslationContextType,
} from "@/utils/staticTranslationDict";

export type AIProviderId = "openai" | "gemini" | "grok";

export interface AIProviderUsage {
  providerId: AIProviderId;
  providerName: string;
  model: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string | null;
  avgLatencyMs: number;
}

export interface AIProviderStatus {
  id: AIProviderId;
  name: string;
  description: string;
  enabled: boolean;
  isPrimary: boolean;
  priorityOrder: number;
  model: string;
  availableModels: string[];
  configured: boolean;
  keyHint: string;
  connectionStatus: "connected" | "configured" | "not_configured" | "error";
  lastTestAt: string | null;
  usage: AIProviderUsage;
}

export interface AIProvidersResponse {
  defaultProvider: AIProviderId;
  timeoutMs: number;
  maxRetries: number;
  translationVersion: string;
  cacheBackend: "postgresql" | "local-file-fallback";
  providers: AIProviderStatus[];
}

export interface AIUsageSummaryResponse {
  providers: AIProviderUsage[];
  totals: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    totalTokens: number;
  };
  cache: {
    backend: "postgresql" | "local-file-fallback";
    totalEntries: number;
    totalCacheHits: number;
  };
}

export interface AIProviderTestResult {
  providerId: AIProviderId;
  success: boolean;
  status: "connected" | "error" | "not_configured";
  model: string;
  latencyMs: number;
  sampleOutput?: string;
  errorMessage?: string;
}

export interface TranslateResult {
  translatedText: string;
  detectedSourceLang: Language | "mixed";
  source:
    | "static_dictionary"
    | "local_cache"
    | "cache"
    | "ai"
    | "static_fallback";
  providerUsed: string;
  model?: string;
  cacheHit: boolean;
  fallbackUsed: boolean;
  attempts?: Array<{ providerId: AIProviderId; error: string }>;
}

export interface DetectResult {
  language: "en" | "ta" | "mixed" | "unknown";
  confidence: number;
  providerUsed: string;
  model?: string;
  fallbackUsed: boolean;
}

export interface SimplifyResult {
  simplifiedText: string;
  providerUsed: string;
  model?: string;
  fallbackUsed: boolean;
}

export interface ExplainResult {
  explanation: string;
  actionSummary: string;
  providerUsed: string;
  model?: string;
  fallbackUsed: boolean;
}

export interface BackendSessionUser {
  username: string;
  role: "admin";
}

const TOKEN_STORAGE_KEY = "vsg_hrms_backend_jwt";
const USER_STORAGE_KEY = "vsg_hrms_backend_user";
const LOCAL_AI_CACHE_KEY = "vsg_hrms_ai_cache_v1";
const CACHE_VERSION = "v1";

interface LocalCacheEntry {
  translatedText: string;
  detectedSourceLang: Language | "mixed";
  providerUsed: string;
  model?: string;
  updatedAt: string;
}

function makeLocalCacheKey(
  sourceLang: string,
  targetLang: Language,
  text: string,
  context: TranslationContextType
): string {
  return `${CACHE_VERSION}::${sourceLang}::${targetLang}::${context}::${text.trim()}`;
}

function readLocalCache(): Record<string, LocalCacheEntry> {
  try {
    const raw = localStorage.getItem(LOCAL_AI_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LocalCacheEntry>) : {};
  } catch {
    return {};
  }
}

function writeLocalCache(cache: Record<string, LocalCacheEntry>): void {
  try {
    const keys = Object.keys(cache);
    if (keys.length > 300) {
      for (const oldKey of keys.slice(0, keys.length - 300)) {
        delete cache[oldKey];
      }
    }
    localStorage.setItem(LOCAL_AI_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage quota errors
  }
}

export class BackendAPIError extends Error {
  readonly status: number;
  readonly errorTa?: string;
  constructor(message: string, status: number, errorTa?: string) {
    super(message);
    this.status = status;
    this.errorTa = errorTa;
  }
}

async function backendFetch<T>(
  path: string,
  options: RequestInit = {},
  includeAuth = true
): Promise<T> {
  const token = includeAuth ? sessionStorage.getItem(TOKEN_STORAGE_KEY) : null;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new BackendAPIError(
      "Cannot reach backend AI service. Ensure the Express server is running on port 5000.",
      0,
      "AI சர்வருடன் இணைக்க முடியவில்லை. சர்வர் (Port 5000) இயங்குகிறதா எனச் சரிபார்க்கவும்."
    );
  }

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    errorTa?: string;
  };

  if (!response.ok) {
    if (response.status === 401) {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(USER_STORAGE_KEY);
    }
    throw new BackendAPIError(
      data.error || `Request failed (${response.status})`,
      response.status,
      data.errorTa
    );
  }

  return data as T;
}

export const aiClientService = {
  getSessionUser(): BackendSessionUser | null {
    try {
      const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
      const raw = sessionStorage.getItem(USER_STORAGE_KEY);
      if (!token || !raw) return null;
      return JSON.parse(raw) as BackendSessionUser;
    } catch {
      return null;
    }
  },

  async login(
    username: string,
    password: string
  ): Promise<BackendSessionUser> {
    const res = await backendFetch<{
      token: string;
      user: BackendSessionUser;
    }>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ username, password }),
      },
      false
    );
    sessionStorage.setItem(TOKEN_STORAGE_KEY, res.token);
    sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
    return res.user;
  },

  logout(): void {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(USER_STORAGE_KEY);
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  },

  async verifySession(): Promise<BackendSessionUser | null> {
    const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) return null;
    try {
      const res = await backendFetch<{ user: BackendSessionUser }>("/auth/me", {
        method: "GET",
      });
      if (res.user?.role !== "admin") {
        this.logout();
        return null;
      }
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
      return res.user;
    } catch (err) {
      if (err instanceof BackendAPIError && err.status === 401) {
        this.logout();
        return null;
      }
      // Keep local token only if network offline? Wait: require valid backend check when online
      return this.getSessionUser();
    }
  },

  async checkHealth(): Promise<{
    online: boolean;
    cacheBackend?: "postgresql" | "local-file-fallback";
  }> {
    try {
      const res = await backendFetch<{
        status: string;
        cacheBackend: "postgresql" | "local-file-fallback";
      }>("/health", { method: "GET" }, false);
      return {
        online: res.status === "ok",
        cacheBackend: res.cacheBackend,
      };
    } catch {
      return { online: false };
    }
  },

  async getProviders(): Promise<AIProvidersResponse> {
    return backendFetch<AIProvidersResponse>("/ai/providers");
  },

  async getUsage(): Promise<AIUsageSummaryResponse> {
    return backendFetch<AIUsageSummaryResponse>("/ai/usage");
  },

  async testProvider(
    providerId: AIProviderId
  ): Promise<AIProviderTestResult> {
    return backendFetch<AIProviderTestResult>("/ai/test-provider", {
      method: "POST",
      body: JSON.stringify({ providerId }),
    });
  },

  async updateProvider(
    providerId: AIProviderId,
    updates: { enabled?: boolean; model?: string }
  ): Promise<{ providers: AIProviderStatus[] }> {
    return backendFetch<{ providers: AIProviderStatus[] }>(
      `/ai/providers/${providerId}`,
      {
        method: "PATCH",
        body: JSON.stringify(updates),
      }
    );
  },

  async updatePriority(
    priorityOrder: AIProviderId[]
  ): Promise<{ providers: AIProviderStatus[] }> {
    return backendFetch<{ providers: AIProviderStatus[] }>(
      "/ai/providers/priority",
      {
        method: "PUT",
        body: JSON.stringify({ priorityOrder }),
      }
    );
  },

  /**
   * Performance-first translation pipeline:
   * 1. Static HRMS & Garment Vocabulary Dictionary (0 API calls)
   * 2. LocalStorage Translation Cache (0 backend calls)
   * 3. Single Centralized Backend /api/ai/translate endpoint (PostgreSQL cache + OpenAI/Gemini/Grok fallback)
   */
  async translate(params: {
    text: string;
    sourceLang?: Language | "auto";
    targetLang: Language;
    context?: TranslationContextType;
    simpleTamil?: boolean;
    preferredProvider?: AIProviderId;
  }): Promise<TranslateResult> {
    const cleanText = params.text.trim();
    const context = params.context || "general";
    const sourceLang = params.sourceLang || "auto";

    // Tier 1: Static Dictionary
    const staticHit = lookupFrontendStaticDictionary(
      cleanText,
      params.targetLang,
      context
    );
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

    // Tier 2: Browser LocalStorage Cache
    const cache = readLocalCache();
    const cacheKey = makeLocalCacheKey(
      sourceLang,
      params.targetLang,
      cleanText,
      context
    );
    const localHit = cache[cacheKey];
    if (localHit) {
      return {
        translatedText: localHit.translatedText,
        detectedSourceLang: localHit.detectedSourceLang,
        source: "local_cache",
        providerUsed: localHit.providerUsed,
        model: localHit.model,
        cacheHit: true,
        fallbackUsed: false,
      };
    }

    // Tier 3: Centralized Backend AI Translation Endpoint
    const res = await backendFetch<TranslateResult>("/ai/translate", {
      method: "POST",
      body: JSON.stringify({
        text: cleanText,
        sourceLang,
        targetLang: params.targetLang,
        context,
        simpleTamil: params.simpleTamil !== false,
        preferredProvider: params.preferredProvider,
      }),
    });

    cache[cacheKey] = {
      translatedText: res.translatedText,
      detectedSourceLang: res.detectedSourceLang,
      providerUsed: res.providerUsed,
      model: res.model,
      updatedAt: new Date().toISOString(),
    };
    writeLocalCache(cache);

    return res;
  },

  async detectLanguage(
    text: string,
    preferredProvider?: AIProviderId
  ): Promise<DetectResult> {
    return backendFetch<DetectResult>("/ai/detect-language", {
      method: "POST",
      body: JSON.stringify({ text, preferredProvider }),
    });
  },

  async simplifyText(params: {
    text: string;
    targetLang: Language;
    context?: TranslationContextType;
    preferredProvider?: AIProviderId;
  }): Promise<SimplifyResult> {
    return backendFetch<SimplifyResult>("/ai/simplify", {
      method: "POST",
      body: JSON.stringify({
        text: params.text,
        targetLang: params.targetLang,
        context: params.context || "general",
        preferredProvider: params.preferredProvider,
      }),
    });
  },

  async explainMessage(params: {
    message: string;
    targetLang: Language;
    context?: TranslationContextType;
    preferredProvider?: AIProviderId;
  }): Promise<ExplainResult> {
    return backendFetch<ExplainResult>("/ai/explain", {
      method: "POST",
      body: JSON.stringify({
        message: params.message,
        targetLang: params.targetLang,
        context: params.context || "general",
        preferredProvider: params.preferredProvider,
      }),
    });
  },

  clearLocalCache(): void {
    localStorage.removeItem(LOCAL_AI_CACHE_KEY);
  },
};
