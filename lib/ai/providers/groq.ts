import { AIProvider, AIRequest, AIResponse, ModelRouteEntry } from "../types";

async function callOpenAICompatible(
  endpoint: string,
  apiKey: string,
  entry: ModelRouteEntry,
  request: AIRequest,
  extraHeaders: Record<string, string> = {}
): Promise<AIResponse> {
  const start = Date.now();
  const requestId = request.requestId || `req_${start}`;

  const messages: Array<{ role: string; content: string }> = [];
  if (request.systemInstruction) {
    messages.push({ role: "system", content: request.systemInstruction });
  }
  if (request.history && request.history.length > 0) {
    for (const m of request.history) {
      messages.push({ role: m.role, content: m.content });
    }
  }
  messages.push({ role: "user", content: request.prompt });

  const body: Record<string, unknown> = {
    model: entry.model,
    messages,
  };
  if (typeof request.temperature === "number") body.temperature = request.temperature;
  if (typeof request.maxTokens === "number") body.max_tokens = request.maxTokens;
  if (request.jsonMode && entry.supportsJsonMode) {
    body.response_format = { type: "json_object" };
  }

  const controller = new AbortController();
  const timeoutMs = request.timeoutMs ?? 18_000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...extraHeaders,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const err = new Error(
        `${entry.provider} HTTP ${res.status}: ${errText.slice(0, 200)}`
      ) as Error & { status?: number; headers?: Headers };
      err.status = res.status;
      err.headers = res.headers;
      throw err;
    }

    const data = await res.json();
    const text = (data?.choices?.[0]?.message?.content || "").trim();
    if (!text) {
      throw new Error(`Malformed or empty response from ${entry.provider}`);
    }

    return {
      text,
      provider: entry.provider,
      model: entry.model,
      latencyMs: Date.now() - start,
      requestId,
      usedSearchGrounding: false,
      citedUrls: [],
      groundingQueries: [],
      usage: data?.usage
        ? {
            inputTokens: data.usage.prompt_tokens,
            outputTokens: data.usage.completion_tokens,
            totalTokens: data.usage.total_tokens,
          }
        : undefined,
      fallbackUsed: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

export class GroqProvider implements AIProvider {
  readonly name = "groq" as const;

  async generate(
    entry: ModelRouteEntry,
    request: AIRequest
  ): Promise<AIResponse> {
    const apiKey = process.env[entry.apiKeyEnv]?.trim();
    if (!apiKey) {
      const err = new Error("GROQ_API_KEY is not configured");
      (err as unknown as { status: number }).status = 401;
      throw err;
    }
    return callOpenAICompatible(
      "https://api.groq.com/openai/v1/chat/completions",
      apiKey,
      entry,
      request
    );
  }
}

export { callOpenAICompatible };
