import { Router } from "express";
import { z } from "zod";
import { aiService } from "../ai/ai.service.js";
import { getGarmentGlossary } from "../ai/staticDictionary.js";
import { translationService } from "../ai/translation.service.js";
import { db } from "../config/database.js";
import { env } from "../config/env.js";
import { translationCacheRepo } from "../db/translationCache.repo.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { aiRateLimiter, providerTestRateLimiter, } from "../middleware/rateLimiter.js";
export const aiRouter = Router();
const ProviderIdSchema = z.enum(["openai", "gemini", "grok"]);
const ContextSchema = z
    .enum([
    "attendance",
    "payroll",
    "employee_management",
    "leave_management",
    "reports",
    "biometric_devices",
    "general",
])
    .default("general");
const TranslateSchema = z.object({
    text: z.string().trim().min(1).max(3000),
    sourceLang: z.enum(["en", "ta", "auto"]).default("auto"),
    targetLang: z.enum(["en", "ta"]),
    context: ContextSchema,
    simpleTamil: z.boolean().default(true),
    preferredProvider: ProviderIdSchema.optional(),
});
const DetectSchema = z.object({
    text: z.string().trim().min(1).max(3000),
    preferredProvider: ProviderIdSchema.optional(),
});
const SimplifySchema = z.object({
    text: z.string().trim().min(1).max(3000),
    targetLang: z.enum(["en", "ta"]),
    context: ContextSchema,
    preferredProvider: ProviderIdSchema.optional(),
});
const ExplainSchema = z.object({
    message: z.string().trim().min(1).max(3000),
    targetLang: z.enum(["en", "ta"]),
    context: ContextSchema,
    preferredProvider: ProviderIdSchema.optional(),
});
const TestProviderSchema = z.object({
    providerId: ProviderIdSchema,
});
const UpdateProviderSchema = z.object({
    enabled: z.boolean().optional(),
    model: z.string().trim().min(2).max(80).optional(),
});
const UpdatePrioritySchema = z.object({
    priorityOrder: z.array(ProviderIdSchema).min(3).max(3),
});
// All AI endpoints require authenticated Admin session + rate limiting
aiRouter.use(requireAuth);
aiRouter.use(requireRole(["admin"]));
aiRouter.use(aiRateLimiter);
aiRouter.post("/translate", async (req, res, next) => {
    try {
        const parsed = TranslateSchema.parse(req.body);
        const result = await translationService.translate(parsed);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
aiRouter.post("/detect-language", async (req, res, next) => {
    try {
        const parsed = DetectSchema.parse(req.body);
        const result = await translationService.detectLanguage(parsed);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
aiRouter.post("/simplify", async (req, res, next) => {
    try {
        const parsed = SimplifySchema.parse(req.body);
        const result = await translationService.simplifyText(parsed);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
aiRouter.post("/explain", async (req, res, next) => {
    try {
        const parsed = ExplainSchema.parse(req.body);
        const result = await translationService.explainMessage(parsed);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
aiRouter.get("/providers", async (_req, res, next) => {
    try {
        const providers = await aiService.getProvidersStatus();
        res.json({
            defaultProvider: env.defaultProvider,
            timeoutMs: env.aiTimeoutMs,
            maxRetries: env.aiMaxRetries,
            translationVersion: env.translationVersion,
            cacheBackend: db.getBackendType(),
            providers,
        });
    }
    catch (err) {
        next(err);
    }
});
aiRouter.get("/usage", async (_req, res, next) => {
    try {
        const [usage, cacheStats] = await Promise.all([
            aiService.getUsageSummary(),
            translationCacheRepo.getStats(),
        ]);
        res.json({
            ...usage,
            cache: {
                backend: db.getBackendType(),
                ...cacheStats,
            },
        });
    }
    catch (err) {
        next(err);
    }
});
aiRouter.get("/glossary", (_req, res) => {
    res.json({
        items: getGarmentGlossary(),
    });
});
// Admin-only provider configuration & connection testing endpoints
aiRouter.post("/test-provider", requireRole(["admin"]), providerTestRateLimiter, async (req, res, next) => {
    try {
        const { providerId } = TestProviderSchema.parse(req.body);
        const result = await aiService.testProvider(providerId);
        res.json(result);
    }
    catch (err) {
        next(err);
    }
});
aiRouter.patch("/providers/:providerId", requireRole(["admin"]), async (req, res, next) => {
    try {
        const providerId = ProviderIdSchema.parse(req.params.providerId);
        const updates = UpdateProviderSchema.parse(req.body);
        const providers = await aiService.updateProvider(providerId, updates);
        res.json({ providers });
    }
    catch (err) {
        next(err);
    }
});
aiRouter.put("/providers/priority", requireRole(["admin"]), async (req, res, next) => {
    try {
        const { priorityOrder } = UpdatePrioritySchema.parse(req.body);
        const providers = await aiService.updatePriority(priorityOrder);
        res.json({ providers });
    }
    catch (err) {
        next(err);
    }
});
