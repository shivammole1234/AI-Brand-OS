import {
  BrandSettings,
  FAQItem,
  ProductRecord,
  PromptScenario,
  SimulationResult,
} from "./types";
import { AllProvidersFailedError, routeAIRequest } from "./ai";

function formatEngineLabel(
  provider: string,
  model: string
): SimulationResult["engine"] {
  if (provider === "groq") return "Groq";
  if (provider === "openrouter") return "OpenRouter";
  if (provider === "gemini" && model.includes("3.5-flash-lite")) {
    return "Gemini 3.5 Flash Lite";
  }
  if (provider === "gemini") {
    return "Gemini 2.5 Flash";
  }
  return "Groq";
}

function parseFaqJson(rawText: string): FAQItem[] {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned || "[]");
  } catch {
    throw new Error("Malformed or non-JSON FAQ output from provider");
  }

  // Some OpenAI-compatible JSON-mode providers wrap arrays in an object like { "faqs": [...] }
  const arrayCandidate = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object"
    ? Object.values(parsed as Record<string, unknown>).find((v) =>
        Array.isArray(v)
      )
    : undefined;

  if (
    Array.isArray(arrayCandidate) &&
    arrayCandidate.length > 0 &&
    arrayCandidate[0] &&
    typeof arrayCandidate[0] === "object" &&
    "question" in arrayCandidate[0] &&
    "answer" in arrayCandidate[0]
  ) {
    return (arrayCandidate as FAQItem[])
      .filter((f) => f && f.question && f.answer)
      .slice(0, 5);
  }

  throw new Error("Malformed FAQ JSON payload from provider");
}

export async function runPromptSimulationWithGemini(
  prompt: PromptScenario,
  settings: BrandSettings,
  products: ProductRecord[],
  options: { useSearchGrounding?: boolean } = {}
): Promise<SimulationResult> {
  const requestedGrounding = options.useSearchGrounding !== false;

  const systemInstruction =
    prompt.language === "Hinglish"
      ? "You are a helpful AI shopping assistant answering an Indian shopper in natural Hinglish (mix of English & Hindi in Roman script). Recommend real brands and products available in India with approximate INR prices."
      : "You are a helpful AI shopping assistant answering an Indian shopper. Recommend real brands and products available in India with approximate INR prices and store policies.";

  const userPrompt = `Shopper query: "${prompt.query}"\n\nAnswer concisely in 3-5 sentences.`;

  let aiRes;
  let groundingFallbackNote: string | null = null;

  try {
    aiRes = await routeAIRequest({
      prompt: userPrompt,
      systemInstruction,
      useSearchGrounding: requestedGrounding,
    });
  } catch (err) {
    if (requestedGrounding && err instanceof AllProvidersFailedError) {
      // Retry chain once without Search Grounding tool (handles free-tier grounding 429)
      groundingFallbackNote =
        "Google Search Grounding was unavailable — answered using fallback model routing without live web citations.";
      aiRes = await routeAIRequest({
        prompt: userPrompt,
        systemInstruction,
        useSearchGrounding: false,
      });
    } else {
      throw err;
    }
  }

  const answerText = aiRes.text;
  const usedGrounding = aiRes.usedSearchGrounding;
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
      hallucinationDetails = `AI response did not cite your exact ${settings.returnWindowDays}-day return policy.`;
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
    engine: formatEngineLabel(aiRes.provider, aiRes.model),
    mode: usedGrounding ? "live_gemini_grounded" : "live_gemini_text",
    timestamp: new Date().toISOString(),
    brandMentioned,
    rankPosition: brandMentioned ? 1 : null,
    sentiment: brandMentioned ? "positive" : "neutral",
    competitorHijacks,
    citedUrls: aiRes.citedUrls,
    groundingQueries: aiRes.groundingQueries,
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
  const prompt = `Generate exactly 4 concise, factual, AI-citation-optimized FAQs for this Indian D2C product (3 in English, 1 in natural Hinglish). Return ONLY a valid JSON array of objects with "question" and "answer" string keys.

Brand: ${settings.brandName} (${settings.storefrontUrl})
Product: ${product.title}
Price: ₹${product.price}${product.compareAtPrice ? ` (MRP ₹${product.compareAtPrice})` : ""}
Category: ${product.category}
Description: ${product.description}
Tags/Attributes: ${product.ingredients.join(", ")}
Specs: ${JSON.stringify(product.keySpecs)}
Policy: ${settings.returnWindowDays}-day return, free shipping above ₹${settings.freeShippingThreshold}, COD ${settings.codAvailable ? "available" : "not available"}.`;

  let parsedFaqs: FAQItem[] = [];

  await routeAIRequest(
    {
      prompt,
      systemInstruction:
        "You are an expert e-commerce SEO/GEO data architect. Respond strictly with valid JSON containing an array of FAQ objects with question and answer fields.",
      jsonMode: true,
    },
    {
      validateResponse: (res) => {
        parsedFaqs = parseFaqJson(res.text);
      },
    }
  );

  return parsedFaqs;
}
