import { env, getKeyPresenceSummary, type ProviderId } from "../config/env.js";
import {
  providerConfigRepo,
  type PersistedProviderConfig,
} from "../db/providerConfig.repo.js";

export interface ProviderMetadata {
  id: ProviderId;
  name: string;
  description: string;
  availableModels: string[];
}

export const PROVIDER_METADATA: Record<ProviderId, ProviderMetadata> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    description: "GPT-4o / GPT-4o Mini bilingual translation engine",
    availableModels: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"],
  },
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    description: "Gemini Flash fast multilingual & Tamil translation engine",
    availableModels: [
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash",
      "gemini-flash-latest",
      "gemini-3.8-flash",
    ],
  },
  grok: {
    id: "grok",
    name: "xAI Grok",
    description: "Grok reasoning & contextual enterprise translation engine",
    availableModels: ["grok-2-latest", "grok-3-mini", "grok-beta"],
  },
};

export async function getOrderedProviderConfigs(): Promise<
  PersistedProviderConfig[]
> {
  const configs = await providerConfigRepo.getAll();
  return configs.sort((a, b) => a.priorityOrder - b.priorityOrder);
}

export function getProviderKeySummary(providerId: ProviderId) {
  const keyMap: Record<ProviderId, string> = {
    openai: env.openai.apiKey,
    gemini: env.gemini.apiKey,
    grok: env.grok.apiKey,
  };
  return getKeyPresenceSummary(keyMap[providerId]);
}
