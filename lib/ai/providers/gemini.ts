import { GoogleGenAI } from "@google/genai";
import {
  AIGroundingSource,
  AIProvider,
  AIRequest,
  AIResponse,
  ModelRouteEntry,
} from "../types";

export class GeminiProvider implements AIProvider {
  readonly name = "gemini" as const;

  async generate(
    entry: ModelRouteEntry,
    request: AIRequest
  ): Promise<AIResponse> {
    const apiKey = process.env[entry.apiKeyEnv]?.trim();
    if (!apiKey) {
      const err = new Error("GEMINI_API_KEY is not configured");
      (err as unknown as { status: number }).status = 401;
      throw err;
    }

    const ai = new GoogleGenAI({ apiKey });
    const start = Date.now();
    const requestId = request.requestId || `req_${start}`;

    const parts: string[] = [];
    if (request.systemInstruction) {
      parts.push(`System Instruction:\n${request.systemInstruction}`);
    }
    if (request.history && request.history.length > 0) {
      parts.push(
        "Conversation History:\n" +
          request.history
            .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
            .join("\n")
      );
    }
    parts.push(request.prompt);

    const config: Record<string, unknown> = {};
    if (request.jsonMode) {
      config.responseMimeType = "application/json";
    }
    if (typeof request.temperature === "number") {
      config.temperature = request.temperature;
    }
    if (typeof request.maxTokens === "number") {
      config.maxOutputTokens = request.maxTokens;
    }
    if (request.useSearchGrounding && entry.supportsSearchGrounding && !request.jsonMode) {
      config.tools = [{ googleSearch: {} }];
    }

    const response = await ai.models.generateContent({
      model: entry.model,
      contents: parts.join("\n\n"),
      config: Object.keys(config).length > 0 ? config : undefined,
    });

    const text = (response.text || "").trim();
    if (!text) {
      throw new Error("Malformed or empty response from Gemini");
    }

    const candidate = response.candidates?.[0];
    const groundingMetadata = candidate?.groundingMetadata as
      | {
          webSearchQueries?: string[];
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        }
      | undefined;

    const citedUrls: AIGroundingSource[] = (groundingMetadata?.groundingChunks || [])
      .filter((c) => c.web?.uri)
      .slice(0, 6)
      .map((c) => {
        const url = c.web!.uri!;
        let domain = url;
        try {
          domain = new URL(url).hostname.replace(/^www\./, "");
        } catch {
          // keep raw
        }
        return {
          title: c.web?.title || domain,
          url,
          domain,
        };
      });

    const usageMeta = response.usageMetadata as
      | { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number }
      | undefined;

    return {
      text,
      provider: "gemini",
      model: entry.model,
      latencyMs: Date.now() - start,
      requestId,
      usedSearchGrounding: Boolean(config.tools),
      citedUrls,
      groundingQueries: groundingMetadata?.webSearchQueries || [],
      usage: usageMeta
        ? {
            inputTokens: usageMeta.promptTokenCount,
            outputTokens: usageMeta.candidatesTokenCount,
            totalTokens: usageMeta.totalTokenCount,
          }
        : undefined,
      fallbackUsed: false,
    };
  }
}
