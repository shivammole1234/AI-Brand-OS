import {
  BrandPolicies,
  BrandProfile,
  BrandSettings,
  ProductRecord,
} from "../types";
import {
  canPublishFact,
  canPublishPolicy,
  isProductApprovedForDistribution,
  isValidHttpUrl,
} from "../schema/approval";

export interface LlmsTxtBuildResult {
  content: string;
  generatedAt: string;
  includedProductsCount: number;
  excludedProductsCount: number;
  includedPoliciesCount: number;
  excludedPoliciesCount: number;
  includedFaqsCount: number;
}

const POLICY_LABELS: Array<[keyof BrandPolicies, string]> = [
  ["shipping", "Shipping Policy"],
  ["deliveryEstimates", "Delivery Estimates"],
  ["cod", "Cash on Delivery (COD)"],
  ["returns", "Returns Policy"],
  ["refunds", "Refunds Policy"],
  ["exchanges", "Exchanges Policy"],
  ["cancellation", "Cancellation Policy"],
  ["contact", "Contact Information"],
];

export function buildLlmsTxtResult(
  settings: BrandSettings,
  products: ProductRecord[],
  brandProfile?: BrandProfile
): LlmsTxtBuildResult {
  const generatedAt = new Date().toISOString();
  const brandName =
    brandProfile?.officialName?.trim() ||
    settings.brandName?.trim() ||
    "Brand";
  const description =
    brandProfile?.description?.trim() || settings.tagline?.trim() || "";
  const websiteCandidate = (
    brandProfile?.websiteUrl ||
    settings.storefrontUrl ||
    ""
  ).replace(/\/$/, "");
  const hasValidWebsite = isValidHttpUrl(websiteCandidate);

  const lines: string[] = [`# ${brandName}`];
  if (description) {
    lines.push(`> ${description}`);
  }
  lines.push("");

  // Brand Overview
  lines.push("## Official Brand Information");
  if (hasValidWebsite) {
    lines.push(`- Website: ${websiteCandidate}`);
  }
  if (settings.currency) {
    lines.push(`- Currency: ${settings.currency}`);
  }
  if (brandProfile?.industry?.trim()) {
    lines.push(`- Industry: ${brandProfile.industry.trim()}`);
  }
  lines.push("");

  // Policies — strictly explicitly approved only (never defaults, drafts, or private contact emails)
  const policies = brandProfile?.policies;
  const approvedPolicies: Array<[string, string]> = [];
  for (const [key, label] of POLICY_LABELS) {
    const entry = canPublishPolicy(policies, key);
    if (entry) {
      approvedPolicies.push([label, entry.value.trim()]);
    }
  }

  const includedPoliciesCount = approvedPolicies.length;
  const excludedPoliciesCount = POLICY_LABELS.length - includedPoliciesCount;

  lines.push("## Approved Policies");
  if (approvedPolicies.length > 0) {
    for (const [label, value] of approvedPolicies) {
      lines.push(`- ${label}: ${value}`);
    }
  } else {
    lines.push("- No policies are currently approved for public distribution.");
  }
  lines.push("");

  // Products — strictly approvedForDistribution === true & verified facts only
  const approvedProducts = products.filter((p) =>
    isProductApprovedForDistribution(p)
  );
  const includedProductsCount = approvedProducts.length;
  const excludedProductsCount = products.length - includedProductsCount;
  let includedFaqsCount = 0;

  lines.push("## Products");
  lines.push("");

  if (approvedProducts.length === 0) {
    lines.push("_No products are currently approved for public AI distribution._");
    lines.push("");
  } else {
    for (const p of approvedProducts) {
      const k = p.knowledge;
      const productUrlCandidate =
        p.canonicalUrl ||
        k?.canonicalUrl.value ||
        (hasValidWebsite && p.handle
          ? `${websiteCandidate}/products/${p.handle}`
          : "");
      const validProductUrl = isValidHttpUrl(productUrlCandidate)
        ? productUrlCandidate
        : null;

      lines.push(`### ${p.title}`);
      if (validProductUrl) {
        lines.push(`- URL: ${validProductUrl}`);
      }
      if (typeof p.price === "number" && p.price > 0) {
        lines.push(
          `- Price: ${settings.currency || "INR"} ${p.price.toLocaleString("en-IN")}`
        );
      }
      if (p.sku) {
        lines.push(`- SKU: ${p.sku}`);
      }
      if (p.category && p.category !== "Uncategorized") {
        lines.push(`- Category: ${p.category}`);
      }
      if (canPublishFact(k?.description, p)) {
        lines.push(`- Description: ${k!.description.value.trim()}`);
      }
      if (canPublishFact(k?.gtin, p)) {
        lines.push(`- GTIN: ${k!.gtin.value.trim()}`);
      }
      if (canPublishFact(k?.ingredients, p)) {
        lines.push(`- Ingredients: ${k!.ingredients.value.join(", ")}`);
      }
      if (canPublishFact(k?.benefits, p)) {
        lines.push(`- Benefits: ${k!.benefits.value.join(", ")}`);
      }
      if (canPublishFact(k?.intendedUsage, p)) {
        lines.push(`- Intended Usage: ${k!.intendedUsage.value.trim()}`);
      }
      if (canPublishFact(k?.usageInstructions, p)) {
        lines.push(`- Usage Instructions: ${k!.usageInstructions.value.trim()}`);
      }
      if (canPublishFact(k?.certifications, p)) {
        lines.push(`- Certifications: ${k!.certifications.value.join(", ")}`);
      }

      const verifiedClaims = (k?.claims || []).filter(
        (c) =>
          c.status === "verified" &&
          c.statement.trim().length > 0 &&
          c.sourceType !== "ai_generated"
      );
      if (verifiedClaims.length > 0) {
        lines.push(
          `- Verified Claims: ${verifiedClaims.map((c) => c.statement.trim()).join(" | ")}`
        );
      }

      // Only include verified FAQs (never pending, rejected, or unapproved AI drafts)
      if (k?.faqVerification === "verified" && Array.isArray(p.faqs) && p.faqs.length > 0) {
        lines.push("- FAQs:");
        for (const faq of p.faqs) {
          if (faq.question?.trim() && faq.answer?.trim()) {
            lines.push(`  - Q: ${faq.question.trim()}`);
            lines.push(`    A: ${faq.answer.trim()}`);
            includedFaqsCount++;
          }
        }
      }

      lines.push("");
    }
  }

  lines.push(`Last Updated: ${generatedAt}`);

  return {
    content: lines.join("\n"),
    generatedAt,
    includedProductsCount,
    excludedProductsCount,
    includedPoliciesCount,
    excludedPoliciesCount,
    includedFaqsCount,
  };
}
