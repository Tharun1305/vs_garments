import { aiService, AllProvidersFailedError } from "../ai/ai.service.js";
import { translationService } from "../ai/translation.service.js";
import { db } from "../config/database.js";
import { env } from "../config/env.js";
async function main() {
    await db.init();
    console.log("=== VS GARMENTS AI PROVIDER & FALLBACK TEST ===");
    console.log(`Cache Backend: ${db.getBackendType()}`);
    const providerIds = ["openai", "gemini", "grok"];
    for (const id of providerIds) {
        const res = await aiService.testProvider(id);
        console.log(`[Provider Test] ${id.toUpperCase()}: status=${res.status}, success=${res.success}, model=${res.model}, latency=${res.latencyMs}ms${res.sampleOutput ? `, output="${res.sampleOutput}"` : ""}${res.errorMessage ? `, error="${res.errorMessage}"` : ""}`);
    }
    // 1. Static dictionary Tier 1 test
    const staticRes = await translationService.translate({
        text: "Present",
        sourceLang: "en",
        targetLang: "ta",
        context: "attendance",
    });
    console.log("[Tier 1 Static Dictionary]", staticRes);
    // 2. Dynamic translation + PII preservation + caching test
    const dynamicText = "Worker completed 2 hours extra stitching shift on 08-12-2026; contact 9842211223 or BIO-1005.";
    try {
        const firstPass = await translationService.translate({
            text: dynamicText,
            sourceLang: "en",
            targetLang: "ta",
            context: "attendance",
            simpleTamil: true,
        });
        console.log("[Tier 3 Dynamic Translation]", firstPass);
        const secondPass = await translationService.translate({
            text: dynamicText,
            sourceLang: "en",
            targetLang: "ta",
            context: "attendance",
            simpleTamil: true,
        });
        console.log("[Tier 2 Cache Hit Check]", {
            source: secondPass.source,
            cacheHit: secondPass.cacheHit,
            providerUsed: secondPass.providerUsed,
        });
    }
    catch (err) {
        console.log("[Dynamic Translation Error]", err instanceof Error ? err.message : err);
    }
    // 3. Fallback chain test: put Grok/Gemini ahead of OpenAI or test priority fallback
    const originalOrder = [...env.fallbackPriority];
    await aiService.updatePriority(["grok", "gemini", "openai"]);
    try {
        const fallbackRes = await translationService.translate({
            text: `Please collect your stitching bonus receipt from HR office (${Date.now()}).`,
            sourceLang: "en",
            targetLang: "ta",
            context: "payroll",
            simpleTamil: true,
        });
        console.log("[Fallback Flow Result]", {
            providerUsed: fallbackRes.providerUsed,
            fallbackUsed: fallbackRes.fallbackUsed,
            attempts: fallbackRes.attempts,
            translatedText: fallbackRes.translatedText,
        });
    }
    catch (err) {
        if (err instanceof AllProvidersFailedError) {
            console.log("[All Providers Failed Cleanly]", err.attempts);
        }
    }
    finally {
        await aiService.updatePriority(originalOrder);
    }
    // 4. All providers disabled fallback check -> static dictionary still resolves, dynamic fails cleanly
    await aiService.updateProvider("openai", { enabled: false });
    await aiService.updateProvider("gemini", { enabled: false });
    await aiService.updateProvider("grok", { enabled: false });
    const staticWhileDisabled = await translationService.translate({
        text: "Employee Attendance",
        sourceLang: "en",
        targetLang: "ta",
        context: "attendance",
    });
    console.log("[Static Fallback While AI Disabled]", staticWhileDisabled);
    try {
        await translationService.translate({
            text: `Uncached message ${Date.now()}`,
            sourceLang: "en",
            targetLang: "ta",
            context: "general",
        });
    }
    catch (err) {
        console.log("[Expected Clean Failure When All Disabled]", err instanceof AllProvidersFailedError ? err.message : err);
    }
    finally {
        await aiService.updateProvider("openai", { enabled: true });
        await aiService.updateProvider("gemini", { enabled: true });
        await aiService.updateProvider("grok", { enabled: true });
    }
    await db.close();
}
main().catch((err) => {
    console.error(err);
    process.exit(1);
});
