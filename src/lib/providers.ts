export const PROVIDER_IDS = ["openai", "xai", "gemini", "groq", "openrouter", "custom"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];
export type Provider = { name: string; base: string; model: string; prefix: string; keys: string };

export const PROVIDERS: Record<ProviderId, Provider> = {
  openai: { name: "OpenAI", base: "https://api.openai.com/v1", model: "gpt-6-luna", prefix: "sk-", keys: "https://platform.openai.com/api-keys" },
  xai: { name: "xAI Grok", base: "https://api.x.ai/v1", model: "grok-4.7", prefix: "xai-", keys: "https://console.x.ai" },
  gemini: { name: "Google Gemini", base: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-helium", prefix: "AIza", keys: "https://aistudio.google.com/apikey" },
  groq: { name: "Groq", base: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", prefix: "gsk_", keys: "https://console.groq.com/keys" },
  openrouter: { name: "OpenRouter", base: "https://openrouter.ai/api/v1", model: "openai/gpt-6-luna", prefix: "sk-or-", keys: "https://openrouter.ai/keys" },
  custom: { name: "Custom endpoint", base: "", model: "", prefix: "", keys: "" },
};

/** Used for a key from the environment, which comes without a provider name. */
export const providerForKey = (key: string): ProviderId =>
  (["openrouter", "xai", "groq", "gemini"] as const).find((id) => key.startsWith(PROVIDERS[id].prefix)) ?? "openai";

export type AiSettings = {
  mode: "live" | "builtin";
  source: "app" | "env" | "none";
  provider: ProviderId; base: string; model: string;
  /** Last characters of the saved key. The key itself never leaves the server. */
  keyHint: string;
  envKey: boolean;
  callsToday: number; dailyLimit: number;
};
