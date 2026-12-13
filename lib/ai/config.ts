import { ModelRouteEntry } from "./types";

export const DEFAULT_USER_ERROR_MESSAGE =
  "AI services are temporarily unavailable. Please try again shortly.";

export const AI_ROUTER_DEFAULTS = {
  maxRetriesPerModel: Math.max(0, Number(process.env.AI_MAX_RETRIES ?? 2)),
  baseBackoffMs: Math.max(50, Number(process.env.AI_BASE_BACKOFF_MS ?? 400)),
  maxBackoffMs: Math.max(200, Number(process.env.AI_MAX_BACKOFF_MS ?? 4000)),
  requestTimeoutMs: Math.max(1000, Number(process.env.AI_REQUEST_TIMEOUT_MS ?? 18000)),
  circuitBreakerFailureThreshold: Math.max(
    1,
    Number(process.env.AI_CB_FAILURE_THRESHOLD ?? 3)
  ),
  circuitBreakerCooldownMs: Math.max(
    5000,
    Number(process.env.AI_CB_COOLDOWN_MS ?? 60_000)
  ),
};

export function getModelPriorityList(): ModelRouteEntry[] {
  const geminiPrimary =
    process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const geminiSecondary = process.env.GEMINI_SECONDARY_MODEL?.trim() || "";
  const groqModel =
    process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
  const openRouterModel =
    process.env.OPENROUTER_MODEL?.trim() ||
    "meta-llama/llama-3.3-70b-instruct:free";

  const routes: ModelRouteEntry[] = [
    {
      id: "groq-primary",
      provider: "groq",
      model: groqModel,
      apiKeyEnv: "GROQ_API_KEY",
      enabled: Boolean(process.env.GROQ_API_KEY?.trim()),
      supportsSearchGrounding: false,
      supportsJsonMode: true,
      estimatedCostPer1kTokensUsd: 0, // Groq free tier eligible
    },
    {
      id: "openrouter-fallback",
      provider: "openrouter",
      model: openRouterModel,
      apiKeyEnv: "OPENROUTER_API_KEY",
      enabled: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
      supportsSearchGrounding: false,
      supportsJsonMode: true,
      estimatedCostPer1kTokensUsd: 0, // :free model variants
    },
    {
      id: "gemini-fallback",
      provider: "gemini",
      model: geminiPrimary,
      apiKeyEnv: "GEMINI_API_KEY",
      enabled: Boolean(process.env.GEMINI_API_KEY?.trim()),
      supportsSearchGrounding: true,
      supportsJsonMode: true,
      estimatedCostPer1kTokensUsd: 0, // Free tier eligible
    },
    ...(geminiSecondary
      ? [
          {
            id: "gemini-secondary",
            provider: "gemini" as const,
            model: geminiSecondary,
            apiKeyEnv: "GEMINI_API_KEY",
            enabled: Boolean(process.env.GEMINI_API_KEY?.trim()),
            supportsSearchGrounding: true,
            supportsJsonMode: true,
            estimatedCostPer1kTokensUsd: 0,
          },
        ]
      : []),
  ];

  // Optional explicit priority reordering via env var: e.g. AI_MODEL_PRIORITY=groq,gemini,openrouter
  const customOrder = process.env.AI_MODEL_PRIORITY?.trim();
  if (customOrder) {
    const orderList = customOrder
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    routes.sort((a, b) => {
      const ia = orderList.indexOf(a.provider);
      const ib = orderList.indexOf(b.provider);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }

  return routes;
}
