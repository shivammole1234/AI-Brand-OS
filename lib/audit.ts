import {
  AuditIssue,
  BrandProfile,
  BrandSettings,
  FAQItem,
  ProductRecord,
} from "./types";
import { buildProductJsonLdResult } from "./schema/product-jsonld";
import { buildLlmsTxtResult } from "./llms/generator";

export function generateProductJsonLd(
  product: ProductRecord,
  settings: BrandSettings,
  brandProfile?: BrandProfile
): string {
  return buildProductJsonLdResult(product, settings, brandProfile).jsonLd;
}

export function generateDefaultFaqs(
  product: ProductRecord,
  settings: BrandSettings
): FAQItem[] {
  const specsList = Object.entries(product.keySpecs)
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${v}`)
    .join(", ");

  return [
    {
      question: `What is the exact price of ${product.title} in India?`,
      answer: `${product.title} is priced at ₹${product.price.toLocaleString("en-IN")}${
        product.compareAtPrice
          ? ` (MRP ₹${product.compareAtPrice.toLocaleString("en-IN")})`
          : ""
      } directly on ${settings.storefrontUrl}.`,
    },
    {
      question: `What are the specifications of ${product.title}?`,
      answer: specsList
        ? `Verified specifications: ${specsList}.`
        : `Refer to the official product page on ${settings.storefrontUrl}.`,
    },
  ];
}

export function generateLlmsTxt(
  settings: BrandSettings,
  products: ProductRecord[],
  brandProfile?: BrandProfile
): string {
  return buildLlmsTxtResult(settings, products, brandProfile).content;
}

export function auditProduct(product: ProductRecord): {
  score: number;
  issues: AuditIssue[];
  hallucinationRisk: "low" | "medium" | "high";
} {
  const issues: AuditIssue[] = [];
  let score = 100;

  if (product.schemaStatus === "missing") {
    score -= 30;
    issues.push({
      id: `iss_${product.id}_schema`,
      severity: "critical",
      category: "schema",
      title: "Missing Product JSON-LD markup",
      description:
        "Storefront lacks machine-readable Product, Offer, and Brand structured data.",
      impact: "Invisible to AI shopping agents",
      fixAvailable: true,
    });
  } else if (product.schemaStatus === "partial") {
    score -= 14;
    issues.push({
      id: `iss_${product.id}_schema`,
      severity: "warning",
      category: "schema",
      title: "Incomplete JSON-LD properties",
      description:
        "Missing additionalProperty attributes or priceValidUntil / INR offer metadata.",
      impact: "Elevated price & spec hallucination risk",
      fixAvailable: true,
    });
  }

  if (!product.policyLinked) {
    score -= 15;
    issues.push({
      id: `iss_${product.id}_policy`,
      severity: "critical",
      category: "policy",
      title: "MerchantReturnPolicy not linked",
      description:
        "AI assistants cannot verify your Indian return window or COD eligibility.",
      impact: "High policy mismatch risk",
      fixAvailable: true,
    });
  }

  if (product.faqStatus === "missing" || product.faqs.length === 0) {
    score -= 15;
    issues.push({
      id: `iss_${product.id}_faq`,
      severity: "warning",
      category: "faq",
      title: "No FAQPage schema or citation capsules",
      description:
        "Add English & Hinglish Q&A blocks so AI engines cite your store directly.",
      impact: "-15% Share of AI Voice",
      fixAvailable: true,
    });
  } else if (product.faqStatus === "draft") {
    score -= 6;
    issues.push({
      id: `iss_${product.id}_faq_draft`,
      severity: "info",
      category: "faq",
      title: "FAQPage schema not yet published",
      description:
        "Draft FAQs exist locally; verify and push them to Shopify to make them crawlable.",
      impact: "Pending citation lift",
      fixAvailable: true,
    });
  }

  if (!product.llmsIndexed) {
    score -= 15;
    issues.push({
      id: `iss_${product.id}_llms`,
      severity: "critical",
      category: "content",
      title: "Excluded from /llms.txt index",
      description: "This SKU is missing from your machine-readable /llms.txt manifest.",
      impact: "AI bots skip this SKU during discovery",
      fixAvailable: true,
    });
  }

  if (product.description.length < 90) {
    score -= 8;
    issues.push({
      id: `iss_${product.id}_desc`,
      severity: "info",
      category: "content",
      title: "Short product description",
      description:
        "Enrich with clear benefits, skin/hair type, and dosage/usage context.",
      impact: "Weak semantic retrieval",
      fixAvailable: false,
    });
  }

  const finalScore = Math.max(15, Math.min(100, score));
  const criticalCount = issues.filter((i) => i.severity === "critical").length;
  const hallucinationRisk =
    criticalCount >= 1 || finalScore < 60
      ? "high"
      : finalScore < 80
      ? "medium"
      : "low";

  return { score: finalScore, issues, hallucinationRisk };
}
