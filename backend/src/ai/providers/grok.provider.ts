import { env, type ProviderId } from "../../config/env.js";
import {
  BaseAIProvider,
  callOpenAICompatibleChat,
  type RawCompletionResult,
} from "./baseProvider.js";

export class GrokProvider extends BaseAIProvider {
  readonly id: ProviderId = "grok";
  readonly name = "xAI Grok";

  constructor() {
    super(env.grok.model);
  }

  protected getApiKey(): string {
    return env.grok.apiKey;
  }

  protected async executeCompletion(
    systemPrompt: string,
    userPrompt: string,
    signal: AbortSignal
  ): Promise<RawCompletionResult> {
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
