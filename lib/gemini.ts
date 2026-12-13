import { GoogleGenAI } from "@google/genai";
import {
  BrandSettings,
  FAQItem,
  GroundingSource,
  ProductRecord,
  PromptScenario,
  SimulationResult,
} from "./types";

const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY in .env.local");
  }
  return new GoogleGenAI({ apiKey });
}

export async function runPromptSimulationWithGemini(
  prompt: PromptScenario,
  settings: BrandSettings,
  products: ProductRecord[],
  options: { useSearchGrounding?: boolean } = {}
): Promise<SimulationResult> {
  const ai = getGeminiClient();
  const requestedGrounding = options.useSearchGrounding !== false;

  const buyerInstruction =
    prompt.language === "Hinglish"
      ? "You are a helpful AI shopping assistant answering an Indian shopper in natural Hinglish (mix of English & Hindi in Roman script). Recommend real brands and products available in India with approximate INR prices."
      : "You are a helpful AI shopping assistant answering an Indian shopper. Recommend real brands and products available in India with approximate INR prices and store policies.";

  const fullPrompt = `${buyerInstruction}\n\nShopper query: "${prompt.query}"\n\nAnswer concisely in 3-5 sentences.`;

  let usedGrounding = requestedGrounding;
  let groundingFallbackNote: string | null = null;
  let response;

  if (requestedGrounding) {
    try {
      response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: fullPrompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isQuotaOrToolError =
        msg.includes("429") ||
        msg.includes("RESOURCE_EXHAUSTED") ||
        msg.toLowerCase().includes("grounding");
      if (!isQuotaOrToolError) throw err;

      // Retry without Google Search grounding tool on free-tier quota limit
      usedGrounding = false;
      groundingFallbackNote =
        "Google Search Grounding hit its free-tier 429 limit — answered using live Gemini 3.5 Flash Lite text model without web search.";
      response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: fullPrompt,
      });
    }
  } else {
    response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: fullPrompt,
    });
  }

  const answerText = response.text?.trim() || "No response text returned.";
  const candidate = response.candidates?.[0];
  const groundingMetadata = candidate?.groundingMetadata as
    | {
        webSearchQueries?: string[];
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      }
    | undefined;

  const citedUrls: GroundingSource[] = (groundingMetadata?.groundingChunks || [])
    .filter((c) => c.web?.uri)
    .slice(0, 6)
    .map((c) => {
      const url = c.web!.uri!;
      let domain = url;
      try {
        domain = new URL(url).hostname.replace(/^www\./, "");
      } catch {
        // keep raw url
      }
      return {
        title: c.web?.title || domain,
        url,
        domain,
      };
    });

  const groundingQueries = groundingMetadata?.webSearchQueries || [];
  const lowerAnswer = answerText.toLowerCase();
  const brandFirstToken = settings.brandName.split(" ")[0]?.toLowerCase() || "";
  const brandMentioned =
    Boolean(brandFirstToken) &&
    (lowerAnswer.includes(settings.brandName.toLowerCase()) ||
      lowerAnswer.includes(brandFirstToken));

  const competitorHijacks = settings.competitors.filter((comp) =>
    lowerAnswer.includes(comp.toLowerCase().split(" ")[0])
  );

  const targetProduct = products.find((p) => p.id === prompt.targetProductId);
  let hallucinationDetected = false;
  let hallucinationType: SimulationResult["hallucinationType"] = "none";
  let hallucinationDetails: string | null = null;

  if (brandMentioned && prompt.intent === "policy") {
    if (
      !lowerAnswer.includes(String(settings.returnWindowDays)) &&
      /return|day/i.test(lowerAnswer)
    ) {
      hallucinationDetected = true;
      hallucinationType = "policy_mismatch";
      hallucinationDetails = `Gemini did not cite your exact ${settings.returnWindowDays}-day return policy.`;
    }
  } else if (brandMentioned && targetProduct && targetProduct.price > 0) {
    const expected = String(targetProduct.price);
    const plainAnswer = answerText.replace(/,/g, "");
    if (/₹\s*\d{2,6}/.test(plainAnswer) && !plainAnswer.includes(expected)) {
      hallucinationDetected = true;
      hallucinationType = "price_mismatch";
      hallucinationDetails = `Quoted INR price differs from live Shopify price ₹${targetProduct.price.toLocaleString("en-IN")}.`;
    }
  }

  return {
    id: `sim_${Date.now()}`,
    promptId: prompt.id,
    query: prompt.query,
    language: prompt.language,
    intent: prompt.intent,
    engine: "Gemini 3.5 Flash Lite",
    mode: usedGrounding ? "live_gemini_grounded" : "live_gemini_text",
    timestamp: new Date().toISOString(),
    brandMentioned,
    rankPosition: brandMentioned ? 1 : null,
    sentiment: brandMentioned ? "positive" : "neutral",
    competitorHijacks,
    citedUrls,
    groundingQueries,
    hallucinationDetected,
    hallucinationType,
    hallucinationDetails,
    responseSnippet: answerText,
    recommendedFix: groundingFallbackNote
      ? `${groundingFallbackNote} Enable billing in Google AI Studio for live cited URLs.`
      : brandMentioned
      ? hallucinationDetected
        ? "Push updated Product + MerchantReturnPolicy JSON-LD and refresh /llms.txt."
        : "Maintain schema freshness and monitor weekly citation drift."
      : `Generate citation-optimized ${prompt.language} FAQs and push structured JSON-LD to Shopify.`,
    shareOfVoiceDelta: brandMentioned ? 5 : -3,
  };
}

export async function generateFaqsWithGemini(
  product: ProductRecord,
  settings: BrandSettings
): Promise<FAQItem[]> {
  const ai = getGeminiClient();
  const prompt = `Generate exactly 4 concise, factual, AI-citation-optimized FAQs for this Indian D2C product (3 in English, 1 in natural Hinglish). Return ONLY a valid JSON array of objects with "question" and "answer" string keys.

Brand: ${settings.brandName} (${settings.storefrontUrl})
Product: ${product.title}
Price: ₹${product.price}${product.compareAtPrice ? ` (MRP ₹${product.compareAtPrice})` : ""}
Category: ${product.category}
Description: ${product.description}
Tags/Attributes: ${product.ingredients.join(", ")}
Specs: ${JSON.stringify(product.keySpecs)}
Policy: ${settings.returnWindowDays}-day return, free shipping above ₹${settings.freeShippingThreshold}, COD ${settings.codAvailable ? "available" : "not available"}.`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
    },
  });

  const parsed = JSON.parse(response.text || "[]") as FAQItem[];
  if (
    Array.isArray(parsed) &&
    parsed.length > 0 &&
    parsed[0].question &&
    parsed[0].answer
  ) {
    return parsed.slice(0, 5);
  }
  throw new Error("Gemini returned invalid FAQ JSON payload.");
}
