import { AIProvider, AIRequest, AIResponse, ModelRouteEntry } from "../types";
import { callOpenAICompatible } from "./groq";

export class OpenRouterProvider implements AIProvider {
  readonly name = "openrouter" as const;

  async generate(
    entry: ModelRouteEntry,
    request: AIRequest
  ): Promise<AIResponse> {
    const apiKey = process.env[entry.apiKeyEnv]?.trim();
    if (!apiKey) {
      const err = new Error("OPENROUTER_API_KEY is not configured");
      (err as unknown as { status: number }).status = 401;
      throw err;
    }
    return callOpenAICompatible(
      "https://openrouter.ai/api/v1/chat/completions",
      apiKey,
      entry,
      request,
      {
        "HTTP-Referer": process.env.SHOPIFY_STORE_DOMAIN
          ? `https://${process.env.SHOPIFY_STORE_DOMAIN}`
          : "https://localhost:3000",
        "X-Title": "AI Brand OS",
      }
    );
  }
}
