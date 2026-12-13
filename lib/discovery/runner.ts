import crypto from "crypto";
import { routeAIRequest } from "../ai";
import {
  BrandProfile,
  BrandSettings,
  DiscoveryCompetitor,
  DiscoveryObservation,
  DiscoveryPrompt,
  ProductRecord,
} from "../types";
import { analyzeDiscoveryResponse } from "./analyzer";

export const PROVIDER_SUPPORT_STATUS = [
  { id: "groq", name: "Groq API", supported: true, note: "Active via existing routeAIRequest() abstraction." },
  { id: "openrouter", name: "OpenRouter API", supported: true, note: "Active via existing routeAIRequest() abstraction." },
  { id: "gemini", name: "Google Gemini API", supported: true, note: "Active via existing routeAIRequest() (supports Search Grounding citations when billed)." },
  { id: "chatgpt_consumer", name: "ChatGPT Consumer UI", supported: false, note: "Unsupported (no authorized API; scraping prohibited)." },
  { id: "perplexity_consumer", name: "Perplexity Consumer UI", supported: false, note: "Unsupported (no API key configured)." },
];

export async function runDiscoveryPrompt(params: {
  prompt: DiscoveryPrompt;
  brandProfile: BrandProfile;
  settings: BrandSettings;
  products: ProductRecord[];
  competitors: DiscoveryCompetitor[];
  existingObservations?: DiscoveryObservation[];
  runKey?: string;
  useSearchGrounding?: boolean;
  useAiFn?: typeof routeAIRequest;
}): Promise<{ observation: DiscoveryObservation; duplicate: boolean }> {
  // Duplicate-run protection via optional runKey
  if (params.runKey && params.existingObservations?.length) {
    const existing = params.existingObservations.find(
      (o) => o.runKey === params.runKey
    );
    if (existing) {
      return { observation: existing, duplicate: true };
    }
  }

  const executedAt = new Date().toISOString();
  const start = Date.now();
  const runAi = params.useAiFn || routeAIRequest;

  try {
    const aiRes = await runAi({
      prompt: params.prompt.text,
      systemInstruction:
        "You are an AI shopping assistant answering an Indian shopper neutrally and concisely.",
      useSearchGrounding: Boolean(params.useSearchGrounding),
    });

    const analysis = analyzeDiscoveryResponse({
      rawResponse: aiRes.text,
      citedUrls: aiRes.citedUrls || [],
      brandProfile: params.brandProfile,
      settings: params.settings,
      products: params.products,
      competitors: params.competitors,
      targetProductId: params.prompt.targetProductId,
    });

    const observation: DiscoveryObservation = {
      id: `obs_${crypto.randomUUID().slice(0, 8)}`,
      promptId: params.prompt.id,
      promptText: params.prompt.text,
      promptCategory: params.prompt.category,
      targetProductId: params.prompt.targetProductId,
      runKey: params.runKey,
      status: "succeeded",
      provider: aiRes.provider,
      model: aiRes.model,
      queryMethod: aiRes.usedSearchGrounding ? "api_grounded_search" : "api_text",
      executedAt,
      latencyMs: Date.now() - start,
      rawResponse: aiRes.text,
      ...analysis,
    };

    return { observation, duplicate: false };
  } catch (err) {
    const observation: DiscoveryObservation = {
      id: `obs_${crypto.randomUUID().slice(0, 8)}`,
      promptId: params.prompt.id,
      promptText: params.prompt.text,
      promptCategory: params.prompt.category,
      targetProductId: params.prompt.targetProductId,
      runKey: params.runKey,
      status: "failed",
      provider: "router",
      model: "none",
      queryMethod: "api_text",
      executedAt,
      latencyMs: Date.now() - start,
      rawResponse: "",
      error: err instanceof Error ? err.message : "Monitoring execution failed",
      brandMentioned: false,
      brandMentionOrder: null,
      mentionedProducts: [],
      mentionedCompetitors: [],
      coOccurrenceWithBrand: false,
      citationAvailability: "unavailable",
      citations: [],
      officialDomainCited: false,
      priceChecks: [],
      productAccuracyWarnings: [],
      unsupportedClaims: [],
    };
    return { observation, duplicate: false };
  }
}
