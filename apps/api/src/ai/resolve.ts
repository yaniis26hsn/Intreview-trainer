import { env } from "../config/env.ts"
import { InterviewAi, ResolvedProvider } from "./provider.ts"
import { FakeProvider } from "./protocols/fake.ts"

export function resolveProvider(
  _providerConfigId?: string | null,
  _userDefaultPreset?: string | null,
): { provider: InterviewAi; resolved: ResolvedProvider } | { error: { code: string; message: string; details?: unknown } } {
  if (env.DEMO_ENABLED && env.FALLBACK_AI_API_KEY) {
    return {
      provider: new FakeProvider(),
      resolved: {
        protocol: "OPENAI_COMPATIBLE",
        baseUrl: env.FALLBACK_AI_BASE_URL ?? "https://api.openai.com/v1",
        apiKey: env.FALLBACK_AI_API_KEY,
        model: env.FALLBACK_AI_MODEL,
        preset: "OPENAI",
      },
    }
  }

  if (env.AI_PROVIDER === "fake") {
    return {
      provider: new FakeProvider(),
      resolved: {
        protocol: "OPENAI_COMPATIBLE",
        baseUrl: "http://localhost:1",
        apiKey: "fake-key",
        model: env.FALLBACK_AI_MODEL,
        preset: "OPENAI",
      },
    }
  }

  return {
    error: {
      code: "PROVIDER_REQUIRED",
      message: "Connect an AI provider to run interviews.",
      details: { suggestedPresets: ["OPENROUTER", "OPENAI", "ANTHROPIC", "OLLAMA"] },
    },
  }
}
