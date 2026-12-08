import { env, type ProviderId } from "../../config/env.js";
import { BaseAIProvider, type RawCompletionResult } from "./baseProvider.js";

export class GeminiProvider extends BaseAIProvider {
  readonly id: ProviderId = "gemini";
  readonly name = "Google Gemini";

  constructor() {
    super(env.gemini.model);
  }

  protected getApiKey(): string {
    return env.gemini.apiKey;
  }

  protected async executeCompletion(
    systemPrompt: string,
    userPrompt: string,
    signal: AbortSignal
  ): Promise<RawCompletionResult> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.getApiKey(),
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
      signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      let cleanDetail = response.statusText;
      try {
        const parsed = JSON.parse(errText) as {
          error?: { message?: string };
        };
        if (parsed.error?.message) cleanDetail = parsed.error.message;
      } catch {
        if (errText) cleanDetail = errText.slice(0, 200);
      }
      throw new Error(`Gemini HTTP ${response.status}: ${cleanDetail}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error("Gemini returned empty response content");
    }

    return {
      text,
      usage: {
        promptTokens: data.usageMetadata?.promptTokenCount || 0,
        completionTokens: data.usageMetadata?.candidatesTokenCount || 0,
        totalTokens: data.usageMetadata?.totalTokenCount || 0,
      },
    };
  }
}
