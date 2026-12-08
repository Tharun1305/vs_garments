import { env, type ProviderId } from "../../config/env.js";
import {
  BaseAIProvider,
  callOpenAICompatibleChat,
  type RawCompletionResult,
} from "./baseProvider.js";

export class OpenAIProvider extends BaseAIProvider {
  readonly id: ProviderId = "openai";
  readonly name = "OpenAI";

  constructor() {
    super(env.openai.model);
  }

  protected getApiKey(): string {
    return env.openai.apiKey;
  }

  protected async executeCompletion(
    systemPrompt: string,
    userPrompt: string,
    signal: AbortSignal
  ): Promise<RawCompletionResult> {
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
