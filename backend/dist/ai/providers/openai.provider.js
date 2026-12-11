import { env } from "../../config/env.js";
import { BaseAIProvider, callOpenAICompatibleChat, } from "./baseProvider.js";
export class OpenAIProvider extends BaseAIProvider {
    id = "openai";
    name = "OpenAI";
    constructor() {
        super(env.openai.model);
    }
    getApiKey() {
        return env.openai.apiKey;
    }
    async executeCompletion(systemPrompt, userPrompt, signal) {
        return callOpenAICompatibleChat({
            endpoint: "https://api.openai.com/v1/chat/completions",
            apiKey: this.getApiKey(),
            model: this.model,
            systemPrompt,
            userPrompt,
            signal,
            useJsonResponseFormat: true,
            providerLabel: "OpenAI",
        });
    }
}
