import { env, isKeyConfigured, type ProviderId } from "../../config/env.js";
import {
  buildDetectLanguagePrompt,
  buildExplainPrompt,
  buildSimplifyPrompt,
  buildTranslatePrompt,
  TRANSLATION_SYSTEM_PROMPT,
} from "../prompt.templates.js";
import {
  DetectOutputSchema,
  ExplainOutputSchema,
  extractJsonObject,
  SimplifyOutputSchema,
  TranslateOutputSchema,
  type AIDetectInput,
  type AIDetectResult,
  type AIExplainInput,
  type AIExplainResult,
  type AIProvider,
  type AISimplifyInput,
  type AISimplifyResult,
  type AITranslateInput,
  type AITranslateResult,
  type ProviderTestResult,
  type ProviderUsageStats,
  type TokenUsage,
} from "./aiProvider.interface.js";

export interface RawCompletionResult {
  text: string;
  usage: TokenUsage;
}

export abstract class BaseAIProvider implements AIProvider {
  abstract readonly id: ProviderId;
  abstract readonly name: string;

  protected model: string;
  private stats: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    totalLatencyMs: number;
    lastSuccessAt: string | null;
    lastErrorAt: string | null;
    lastErrorMessage: string | null;
  };

  constructor(defaultModel: string) {
    this.model = defaultModel;
    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      totalLatencyMs: 0,
      lastSuccessAt: null,
      lastErrorAt: null,
      lastErrorMessage: null,
    };
  }

  protected abstract getApiKey(): string;

  protected abstract executeCompletion(
    systemPrompt: string,
    userPrompt: string,
    signal: AbortSignal
  ): Promise<RawCompletionResult>;

  isConfigured(): boolean {
    return isKeyConfigured(this.getApiKey());
  }

  getModel(): string {
    return this.model;
  }

  setModel(model: string): void {
    if (model.trim()) {
      this.model = model.trim();
    }
  }

  private async runWithTracking<T>(
    userPrompt: string,
    parser: (rawText: string) => T
  ): Promise<{ parsed: T; usage: TokenUsage; latencyMs: number }> {
    if (!this.isConfigured()) {
      throw new Error(`${this.name} API key is not configured on the backend`);
    }

    const startedAt = Date.now();
    this.stats.totalRequests += 1;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.aiTimeoutMs);

    try {
      const completion = await this.executeCompletion(
        TRANSLATION_SYSTEM_PROMPT,
        userPrompt,
        controller.signal
      );
      const parsedJson = extractJsonObject(completion.text);
      const parsed = parser(JSON.stringify(parsedJson));

      const latencyMs = Date.now() - startedAt;
      this.stats.successfulRequests += 1;
      this.stats.promptTokens += completion.usage.promptTokens;
      this.stats.completionTokens += completion.usage.completionTokens;
      this.stats.totalTokens += completion.usage.totalTokens;
      this.stats.totalLatencyMs += latencyMs;
      this.stats.lastSuccessAt = new Date().toISOString();
      this.stats.lastErrorMessage = null;

      return { parsed, usage: completion.usage, latencyMs };
    } catch (err) {
      const isAbort =
        err instanceof Error &&
        (err.name === "AbortError" || err.message.includes("aborted"));
      const msg = isAbort
        ? `${this.name} request timed out after ${env.aiTimeoutMs}ms`
        : err instanceof Error
          ? err.message
          : `${this.name} request failed`;

      this.stats.failedRequests += 1;
      this.stats.lastErrorAt = new Date().toISOString();
      this.stats.lastErrorMessage = msg;
      throw new Error(msg);
    } finally {
      clearTimeout(timer);
    }
  }

  async translate(input: AITranslateInput): Promise<AITranslateResult> {
    const prompt = buildTranslatePrompt(input);
    const { parsed, usage, latencyMs } = await this.runWithTracking(
      prompt,
      (raw) => TranslateOutputSchema.parse(JSON.parse(raw))
    );
    return {
      translatedText: parsed.translatedText,
      detectedSourceLang: parsed.detectedSourceLang,
      providerId: this.id,
      model: this.model,
      usage,
      latencyMs,
    };
  }

  async detectLanguage(input: AIDetectInput): Promise<AIDetectResult> {
    const prompt = buildDetectLanguagePrompt(input);
    const { parsed, usage, latencyMs } = await this.runWithTracking(
      prompt,
      (raw) => DetectOutputSchema.parse(JSON.parse(raw))
    );
    return {
      language: parsed.language,
      confidence: parsed.confidence,
      providerId: this.id,
      model: this.model,
      usage,
      latencyMs,
    };
  }

  async simplifyText(input: AISimplifyInput): Promise<AISimplifyResult> {
    const prompt = buildSimplifyPrompt(input);
    const { parsed, usage, latencyMs } = await this.runWithTracking(
      prompt,
      (raw) => SimplifyOutputSchema.parse(JSON.parse(raw))
    );
    return {
      simplifiedText: parsed.simplifiedText,
      providerId: this.id,
      model: this.model,
      usage,
      latencyMs,
    };
  }

  async explainMessage(input: AIExplainInput): Promise<AIExplainResult> {
    const prompt = buildExplainPrompt(input);
    const { parsed, usage, latencyMs } = await this.runWithTracking(
      prompt,
      (raw) => ExplainOutputSchema.parse(JSON.parse(raw))
    );
    return {
      explanation: parsed.explanation,
      actionSummary: parsed.actionSummary,
      providerId: this.id,
      model: this.model,
      usage,
      latencyMs,
    };
  }

  getUsage(): ProviderUsageStats {
    const avgLatencyMs =
      this.stats.successfulRequests > 0
        ? Math.round(this.stats.totalLatencyMs / this.stats.successfulRequests)
        : 0;
    return {
      providerId: this.id,
      providerName: this.name,
      model: this.model,
      totalRequests: this.stats.totalRequests,
      successfulRequests: this.stats.successfulRequests,
      failedRequests: this.stats.failedRequests,
      promptTokens: this.stats.promptTokens,
      completionTokens: this.stats.completionTokens,
      totalTokens: this.stats.totalTokens,
      lastSuccessAt: this.stats.lastSuccessAt,
      lastErrorAt: this.stats.lastErrorAt,
      lastErrorMessage: this.stats.lastErrorMessage,
      avgLatencyMs,
    };
  }

  async testConnection(): Promise<ProviderTestResult> {
    if (!this.isConfigured()) {
      return {
        providerId: this.id,
        success: false,
        status: "not_configured",
        model: this.model,
        latencyMs: 0,
        errorMessage: `${this.name} API key is not configured`,
      };
    }

    const start = Date.now();
    try {
      const res = await this.translate({
        text: "Employee Attendance",
        sourceLang: "en",
        targetLang: "ta",
        context: "attendance",
        simpleTamil: true,
      });
      return {
        providerId: this.id,
        success: true,
        status: "connected",
        model: this.model,
        latencyMs: res.latencyMs,
        sampleOutput: res.translatedText,
      };
    } catch (err) {
      return {
        providerId: this.id,
        success: false,
        status: "error",
        model: this.model,
        latencyMs: Date.now() - start,
        errorMessage: err instanceof Error ? err.message : "Connection failed",
      };
    }
  }
}

/**
 * Shared OpenAI-compatible Chat Completions caller used by OpenAI and xAI Grok.
 */
export async function callOpenAICompatibleChat(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  signal: AbortSignal;
  useJsonResponseFormat?: boolean;
  providerLabel: string;
}): Promise<RawCompletionResult> {
  const body: Record<string, unknown> = {
    model: params.model,
    temperature: 0.1,
    messages: [
      { role: "system", content: params.systemPrompt },
      { role: "user", content: params.userPrompt },
    ],
  };

  if (params.useJsonResponseFormat) {
    body.response_format = { type: "json_object" };
  }

  const response = await fetch(params.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: params.signal,
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    let cleanDetail = response.statusText;
    try {
      const parsedErr = JSON.parse(errBody) as {
        error?: { message?: string } | string;
        message?: string;
      };
      if (typeof parsedErr.error === "string") {
        cleanDetail = parsedErr.error;
      } else if (parsedErr.error?.message) {
        cleanDetail = parsedErr.error.message;
      } else if (parsedErr.message) {
        cleanDetail = parsedErr.message;
      }
    } catch {
      if (errBody) cleanDetail = errBody.slice(0, 200);
    }
    throw new Error(
      `${params.providerLabel} HTTP ${response.status}: ${cleanDetail}`
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };

  const text = data.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error(`${params.providerLabel} returned empty completion content`);
  }

  return {
    text,
    usage: {
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      totalTokens: data.usage?.total_tokens || 0,
    },
  };
}
