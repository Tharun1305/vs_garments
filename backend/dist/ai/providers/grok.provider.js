import { env } from "../../config/env.js";
import { BaseAIProvider, callOpenAICompatibleChat, } from "./baseProvider.js";
export class GrokProvider extends BaseAIProvider {
    id = "grok";
    name = "xAI Grok";
    constructor() {
        super(env.grok.model);
    }
    getApiKey() {
        return env.grok.apiKey;
    }
    async executeCompletion(systemPrompt, userPrompt, signal) {
        return callOpenAICompatibleChat({
            endpoint: "https://api.x.ai/v1/chat/completions",
            apiKey: this.getApiKey(),
            model: this.model,
            systemPrompt,
            userPrompt,
            signal,
            useJsonResponseFormat: false,
            providerLabel: "xAI Grok",
        });
    }
}
