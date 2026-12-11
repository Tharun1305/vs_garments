import { env } from "../config/env.js";
import { providerConfigRepo } from "../db/providerConfig.repo.js";
import { getOrderedProviderConfigs, getProviderKeySummary, PROVIDER_METADATA, } from "./provider.config.js";
import { GeminiProvider } from "./providers/gemini.provider.js";
import { GrokProvider } from "./providers/grok.provider.js";
import { OpenAIProvider } from "./providers/openai.provider.js";
export class AllProvidersFailedError extends Error {
    attempts;
    constructor(attempts) {
        super(attempts.length > 0
            ? `All AI providers failed: ${attempts
                .map((a) => `${a.providerId} (${a.error})`)
                .join("; ")}`
            : "No AI providers are enabled or configured");
        this.name = "AllProvidersFailedError";
        this.attempts = attempts;
    }
}
class AIService {
    providers;
    lastTestResults = new Map();
    constructor() {
        this.providers = {
            openai: new OpenAIProvider(),
            gemini: new GeminiProvider(),
            grok: new GrokProvider(),
        };
    }
    async syncModelsFromConfig() {
        const configs = await getOrderedProviderConfigs();
        for (const cfg of configs) {
            const provider = this.providers[cfg.providerId];
            if (provider && cfg.model) {
                provider.setModel(cfg.model);
            }
        }
        return configs;
    }
    /**
     * Executes an AI operation across enabled providers in configured priority order.
     * Implements bounded per-provider retries and guarantees no infinite loops.
     */
    async executeWithFallback(operationName, context, fn, preferredProviderId) {
        const configs = await this.syncModelsFromConfig();
        const enabledConfigs = configs.filter((c) => c.enabled);
        let orderedIds = enabledConfigs.map((c) => c.providerId);
        if (preferredProviderId && orderedIds.includes(preferredProviderId)) {
            orderedIds = [
                preferredProviderId,
                ...orderedIds.filter((id) => id !== preferredProviderId),
            ];
        }
        const attempted = new Set();
        const attempts = [];
        for (const providerId of orderedIds) {
            if (attempted.has(providerId))
                continue;
            attempted.add(providerId);
            const provider = this.providers[providerId];
            if (!provider.isConfigured()) {
                attempts.push({
                    providerId,
                    error: "API key not configured",
                });
                continue;
            }
            const maxAttemptsForProvider = 1 + env.aiMaxRetries;
            for (let tryIdx = 0; tryIdx < maxAttemptsForProvider; tryIdx++) {
                try {
                    const outcome = await fn(provider);
                    this.lastTestResults.set(providerId, {
                        ok: true,
                        at: new Date().toISOString(),
                    });
                    await providerConfigRepo.logUsage({
                        providerId,
                        operation: operationName,
                        context,
                        cacheHit: false,
                        success: true,
                        latencyMs: outcome.latencyMs,
                        promptTokens: outcome.promptTokens,
                        completionTokens: outcome.completionTokens,
                        totalTokens: outcome.totalTokens,
                    });
                    return {
                        data: outcome.result,
                        attempts,
                        fallbackUsed: attempts.length > 0,
                    };
                }
                catch (err) {
                    const message = err instanceof Error ? err.message : "Provider execution error";
                    const isNonRetryableError = message.includes("HTTP 401") ||
                        message.includes("HTTP 403") ||
                        message.includes("HTTP 400") ||
                        message.includes("HTTP 404") ||
                        message.toLowerCase().includes("no credits remaining") ||
                        message.toLowerCase().includes("insufficient_quota") ||
                        message.includes("not configured");
                    console.error(`[AI] ${operationName} failed on ${providerId} (attempt ${tryIdx + 1}/${maxAttemptsForProvider}): ${message}`);
                    await providerConfigRepo.logUsage({
                        providerId,
                        operation: operationName,
                        context,
                        cacheHit: false,
                        success: false,
                        latencyMs: 0,
                        errorMessage: message,
                    });
                    if (isNonRetryableError || tryIdx === maxAttemptsForProvider - 1) {
                        this.lastTestResults.set(providerId, {
                            ok: false,
                            at: new Date().toISOString(),
                        });
                        attempts.push({ providerId, error: message });
                        break;
                    }
                }
            }
        }
        throw new AllProvidersFailedError(attempts);
    }
    async translate(input, preferredProviderId) {
        const { data, attempts, fallbackUsed } = await this.executeWithFallback("translate", input.context, async (provider) => {
            const result = await provider.translate(input);
            return {
                result,
                promptTokens: result.usage.promptTokens,
                completionTokens: result.usage.completionTokens,
                totalTokens: result.usage.totalTokens,
                latencyMs: result.latencyMs,
            };
        }, preferredProviderId);
        return { result: data, attempts, fallbackUsed };
    }
    async detectLanguage(input, preferredProviderId) {
        const { data, attempts, fallbackUsed } = await this.executeWithFallback("detect_language", "general", async (provider) => {
            const result = await provider.detectLanguage(input);
            return {
                result,
                promptTokens: result.usage.promptTokens,
                completionTokens: result.usage.completionTokens,
                totalTokens: result.usage.totalTokens,
                latencyMs: result.latencyMs,
            };
        }, preferredProviderId);
        return { result: data, attempts, fallbackUsed };
    }
    async simplifyText(input, preferredProviderId) {
        const { data, attempts, fallbackUsed } = await this.executeWithFallback("simplify", input.context, async (provider) => {
            const result = await provider.simplifyText(input);
            return {
                result,
                promptTokens: result.usage.promptTokens,
                completionTokens: result.usage.completionTokens,
                totalTokens: result.usage.totalTokens,
                latencyMs: result.latencyMs,
            };
        }, preferredProviderId);
        return { result: data, attempts, fallbackUsed };
    }
    async explainMessage(input, preferredProviderId) {
        const { data, attempts, fallbackUsed } = await this.executeWithFallback("explain", input.context, async (provider) => {
            const result = await provider.explainMessage(input);
            return {
                result,
                promptTokens: result.usage.promptTokens,
                completionTokens: result.usage.completionTokens,
                totalTokens: result.usage.totalTokens,
                latencyMs: result.latencyMs,
            };
        }, preferredProviderId);
        return { result: data, attempts, fallbackUsed };
    }
    async testProvider(providerId) {
        await this.syncModelsFromConfig();
        const provider = this.providers[providerId];
        const result = await provider.testConnection();
        this.lastTestResults.set(providerId, {
            ok: result.success,
            at: new Date().toISOString(),
        });
        return result;
    }
    async getProvidersStatus() {
        const configs = await this.syncModelsFromConfig();
        const firstEnabled = configs.find((c) => c.enabled)?.providerId || configs[0]?.providerId;
        return configs.map((cfg) => {
            const provider = this.providers[cfg.providerId];
            const meta = PROVIDER_METADATA[cfg.providerId];
            const keySummary = getProviderKeySummary(cfg.providerId);
            const usage = provider.getUsage();
            const testState = this.lastTestResults.get(cfg.providerId);
            let connectionStatus = "not_configured";
            if (!keySummary.configured) {
                connectionStatus = "not_configured";
            }
            else if (testState) {
                connectionStatus = testState.ok ? "connected" : "error";
            }
            else if (usage.lastErrorMessage) {
                connectionStatus = "error";
            }
            else {
                connectionStatus = "configured";
            }
            return {
                id: cfg.providerId,
                name: meta.name,
                description: meta.description,
                enabled: cfg.enabled,
                isPrimary: cfg.providerId === firstEnabled,
                priorityOrder: cfg.priorityOrder,
                model: cfg.model,
                availableModels: meta.availableModels,
                configured: keySummary.configured,
                keyHint: keySummary.keyHint,
                connectionStatus,
                lastTestAt: testState?.at || usage.lastSuccessAt,
                usage,
            };
        });
    }
    async updateProvider(providerId, updates) {
        const configs = await getOrderedProviderConfigs();
        const target = configs.find((c) => c.providerId === providerId);
        if (!target) {
            throw new Error(`Unknown provider: ${providerId}`);
        }
        const nextEnabled = updates.enabled !== undefined ? updates.enabled : target.enabled;
        const nextModel = updates.model?.trim() || target.model;
        await providerConfigRepo.upsert({
            ...target,
            enabled: nextEnabled,
            model: nextModel,
            updatedAt: new Date().toISOString(),
        });
        this.providers[providerId].setModel(nextModel);
        return this.getProvidersStatus();
    }
    async updatePriority(priorityOrder) {
        const configs = await getOrderedProviderConfigs();
        const unique = Array.from(new Set(priorityOrder));
        for (const cfg of configs) {
            if (!unique.includes(cfg.providerId)) {
                unique.push(cfg.providerId);
            }
        }
        for (let i = 0; i < unique.length; i++) {
            const id = unique[i];
            const existing = configs.find((c) => c.providerId === id);
            if (existing) {
                await providerConfigRepo.upsert({
                    ...existing,
                    priorityOrder: i + 1,
                    updatedAt: new Date().toISOString(),
                });
            }
        }
        return this.getProvidersStatus();
    }
    async getUsageSummary() {
        const statuses = await this.getProvidersStatus();
        return {
            providers: statuses.map((s) => s.usage),
            totals: statuses.reduce((acc, s) => ({
                totalRequests: acc.totalRequests + s.usage.totalRequests,
                successfulRequests: acc.successfulRequests + s.usage.successfulRequests,
                failedRequests: acc.failedRequests + s.usage.failedRequests,
                totalTokens: acc.totalTokens + s.usage.totalTokens,
            }), {
                totalRequests: 0,
                successfulRequests: 0,
                failedRequests: 0,
                totalTokens: 0,
            }),
        };
    }
}
export const aiService = new AIService();
