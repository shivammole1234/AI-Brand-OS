import { routeAIRequest } from "./ai";
import {
  BrandProfile,
  FAQItem,
  ProductAISuggestions,
  ProductRecord,
} from "./types";

function cleanJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Malformed AI suggestion JSON payload");
  }
  return parsed as Record<string, unknown>;
}

export async function generateProductReviewSuggestions(
  product: ProductRecord,
  brandProfile: BrandProfile
): Promise<ProductAISuggestions> {
  const prompt = `Review this Shopify product for ${brandProfile.officialName} (${brandProfile.industry}).
Respond ONLY with a valid JSON object matching this exact structure (no markdown, no invented certifications or lab claims):
{
  "missingInfo": ["3-5 specific missing facts a buyer needs"],
  "suggestedDescription": "A crisp, factual 2-3 sentence improved description using only provided details",
  "suggestedUsage": "A concise draft usage explanation for review (mark clearly if general guidance)",
  "customerQuestions": ["4 realistic buyer questions in English or Hinglish"],
  "suggestedFaqs": [{"question": "...", "answer": "..."}]
}

Product Title: ${product.title}
Brand/Vendor: ${product.vendor || brandProfile.officialName}
Category: ${product.category}
Price: ₹${product.price}
Description: ${product.description || "None provided"}
Tags: ${(product.ingredients || []).join(", ") || "None"}
Specs: ${JSON.stringify(product.keySpecs || {})}
Existing FAQs count: ${product.faqs?.length || 0}`;

  let resultObj: Record<string, unknown> = {};

  const aiRes = await routeAIRequest(
    {
      prompt,
      systemInstruction:
        "You are a careful e-commerce content reviewer. Draft factual suggestions strictly for human review. Never invent test results, clinical proof, or certifications.",
      jsonMode: true,
    },
    {
      validateResponse: (res) => {
        resultObj = cleanJsonObject(res.text);
      },
    }
  );

  const toStringArray = (val: unknown): string[] =>
    Array.isArray(val) ? val.map((v) => String(v).trim()).filter(Boolean) : [];

  const suggestedFaqs: FAQItem[] = Array.isArray(resultObj.suggestedFaqs)
    ? resultObj.suggestedFaqs
        .filter(
          (f) =>
            f &&
            typeof f === "object" &&
            "question" in f &&
            "answer" in f
        )
        .map((f) => ({
          question: String((f as Record<string, unknown>).question || "").trim(),
          answer: String((f as Record<string, unknown>).answer || "").trim(),
        }))
        .filter((f) => f.question && f.answer)
        .slice(0, 4)
    : [];

  return {
    missingInfo: toStringArray(resultObj.missingInfo).slice(0, 6),
    suggestedDescription: String(resultObj.suggestedDescription || "").trim(),
    suggestedUsage: String(resultObj.suggestedUsage || "").trim(),
    customerQuestions: toStringArray(resultObj.customerQuestions).slice(0, 6),
    suggestedFaqs,
    provider: aiRes.provider,
    model: aiRes.model,
    generatedAt: new Date().toISOString(),
  };
}
