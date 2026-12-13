import {
  BrandProfile,
  BrandSettings,
  DiscoveryCitation,
  DiscoveryCompetitor,
  DiscoveryMetrics,
  DiscoveryObservation,
  DiscoveryPriceCheck,
  ProductRecord,
  RateMetric,
} from "../types";
import { AIGroundingSource } from "../ai/types";

const UNSUPPORTED_CLAIM_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\bcures?\b|\bpermanent cure\b/i, label: "Unsupported medical cure claim" },
  { regex: /\btreats?\s+(eczema|psoriasis|disease|infection)/i, label: "Unsupported treatment claim" },
  { regex: /\bclinically proven\b/i, label: "Unverified clinical proof claim" },
  { regex: /\b100%\s*(guaranteed|effective|cure)/i, label: "Unverified absolute guarantee" },
  { regex: /\bfda approved\b/i, label: "Unverified regulatory approval claim" },
];

function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function makeRate(numerator: number, denominator: number): RateMetric {
  if (denominator <= 0) return { numerator: 0, denominator: 0, percentage: 0 };
  return {
    numerator,
    denominator,
    percentage: Math.round((numerator / denominator) * 100),
  };
}

export function analyzeDiscoveryResponse(params: {
  rawResponse: string;
  citedUrls: AIGroundingSource[];
  brandProfile: BrandProfile;
  settings: BrandSettings;
  products: ProductRecord[];
  competitors: DiscoveryCompetitor[];
  targetProductId?: string;
}): {
  brandMentioned: boolean;
  brandMentionOrder: number | null;
  mentionedProducts: Array<{ id: string; title: string }>;
  mentionedCompetitors: string[];
  coOccurrenceWithBrand: boolean;
  citationAvailability: "available" | "unavailable";
  citations: DiscoveryCitation[];
  officialDomainCited: boolean;
  priceChecks: DiscoveryPriceCheck[];
  productAccuracyWarnings: string[];
  unsupportedClaims: string[];
} {
  const text = params.rawResponse || "";
  const lower = text.toLowerCase();

  const officialName = (
    params.brandProfile.officialName ||
    params.settings.brandName ||
    ""
  ).trim();
  const brandMentioned =
    officialName.length > 0 && lower.includes(officialName.toLowerCase());
  const brandIndex = brandMentioned ? lower.indexOf(officialName.toLowerCase()) : -1;

  // Mentioned products (actual tracked catalog records)
  const mentionedProducts: Array<{ id: string; title: string }> = [];
  for (const p of params.products) {
    const cleanTitle = p.title.replace(/\s*\(Demo\)\s*/i, "").trim().toLowerCase();
    if (
      (p.title.trim() && lower.includes(p.title.trim().toLowerCase())) ||
      (cleanTitle.length >= 6 && lower.includes(cleanTitle))
    ) {
      mentionedProducts.push({ id: p.id, title: p.title });
    }
  }

  // Only classify manually tracked active competitors
  const activeCompetitors = params.competitors.filter(
    (c) => c.trackingStatus === "active"
  );
  const mentionedCompetitors: string[] = [];
  const competitorIndices: number[] = [];
  for (const c of activeCompetitors) {
    const idx = lower.indexOf(c.name.toLowerCase());
    if (idx !== -1) {
      mentionedCompetitors.push(c.name);
      competitorIndices.push(idx);
    }
  }

  // Reliably compute brand mention order only relative to tracked competitors
  let brandMentionOrder: number | null = null;
  if (brandMentioned && brandIndex >= 0) {
    const beforeBrand = competitorIndices.filter((idx) => idx < brandIndex).length;
    brandMentionOrder = beforeBrand + 1;
  }

  const coOccurrenceWithBrand = brandMentioned && mentionedCompetitors.length > 0;

  // Citations — ONLY use URLs actually returned by the provider (never fabricate!)
  const officialHost = extractHostname(
    params.brandProfile.websiteUrl || params.settings.storefrontUrl || ""
  );
  const competitorHosts = new Set(
    activeCompetitors
      .map((c) => (c.websiteUrl ? extractHostname(c.websiteUrl) : ""))
      .filter(Boolean)
  );

  const citationAvailability: "available" | "unavailable" =
    params.citedUrls && params.citedUrls.length > 0 ? "available" : "unavailable";

  const citations: DiscoveryCitation[] = (params.citedUrls || [])
    .filter((u) => Boolean(u.url))
    .map((u) => {
      const domain = extractHostname(u.url) || u.domain.toLowerCase();
      let classification: DiscoveryCitation["classification"] = "third_party";
      if (officialHost && (domain === officialHost || domain.endsWith(`.${officialHost}`))) {
        classification = "official";
      } else if (competitorHosts.has(domain)) {
        classification = "competitor";
      }
      return {
        url: u.url,
        domain,
        title: u.title,
        classification,
      };
    });

  const officialDomainCited = citations.some((c) => c.classification === "official");

  // Price & product accuracy checks against verified Shopify data
  const priceChecks: DiscoveryPriceCheck[] = [];
  const productAccuracyWarnings: string[] = [];
  const productsToCheck = params.targetProductId
    ? params.products.filter((p) => p.id === params.targetProductId)
    : params.products.filter((p) => mentionedProducts.some((m) => m.id === p.id));

  const plainText = text.replace(/,/g, "");
  const quotedPriceMatches = plainText.match(/(?:₹|INR\s*)\s*(\d{2,6})/gi) || [];
  const quotedPrices = quotedPriceMatches
    .map((m) => Number(m.replace(/[^0-9]/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);

  for (const prod of productsToCheck) {
    if (prod.price > 0 && quotedPrices.length > 0) {
      const exactMatch = quotedPrices.includes(prod.price);
      priceChecks.push({
        productId: prod.id,
        productTitle: prod.title,
        expectedPrice: prod.price,
        currency: params.settings.currency || "INR",
        quotedPrice: exactMatch ? prod.price : quotedPrices[0],
        accurate: exactMatch,
        note: exactMatch
          ? `Matched verified Shopify price ₹${prod.price}.`
          : `Quoted ₹${quotedPrices[0]} differs from verified Shopify price ₹${prod.price}.`,
      });
      if (!exactMatch) {
        productAccuracyWarnings.push(
          `Price mismatch for ${prod.title}: AI quoted ₹${quotedPrices[0]} vs verified ₹${prod.price}.`
        );
      }
    }
    if (prod.knowledge?.approvedForDistribution !== true) {
      productAccuracyWarnings.push(
        `Approved knowledge missing for ${prod.title} — limited accuracy baseline.`
      );
    }
  }

  // Unsupported claims detection
  const unsupportedClaims: string[] = [];
  for (const rule of UNSUPPORTED_CLAIM_PATTERNS) {
    if (rule.regex.test(text)) {
      unsupportedClaims.push(rule.label);
    }
  }

  return {
    brandMentioned,
    brandMentionOrder,
    mentionedProducts,
    mentionedCompetitors,
    coOccurrenceWithBrand,
    citationAvailability,
    citations,
    officialDomainCited,
    priceChecks,
    productAccuracyWarnings,
    unsupportedClaims,
  };
}

export function computeDiscoveryMetrics(
  promptsCount: number,
  observations: DiscoveryObservation[]
): DiscoveryMetrics {
  const successful = observations.filter((o) => o.status === "succeeded");
  const failed = observations.filter((o) => o.status === "failed");
  const denom = successful.length;

  const timestamps = successful
    .map((o) => o.executedAt)
    .filter(Boolean)
    .sort();

  const brandMentions = successful.filter((o) => o.brandMentioned).length;
  const productMentions = successful.filter((o) => o.mentionedProducts.length > 0).length;
  const officialCitations = successful.filter((o) => o.officialDomainCited).length;
  const competitorMentions = successful.filter(
    (o) => o.mentionedCompetitors.length > 0
  ).length;
  const productAccuracyWarningsCount = successful.reduce(
    (sum, o) => sum + o.productAccuracyWarnings.length,
    0
  );
  const unsupportedClaimsCount = successful.reduce(
    (sum, o) => sum + o.unsupportedClaims.length,
    0
  );

  return {
    totalPrompts: promptsCount,
    totalRuns: observations.length,
    successfulRuns: denom,
    failedRuns: failed.length,
    measurementPeriodStart: timestamps[0] || null,
    measurementPeriodEnd: timestamps[timestamps.length - 1] || null,
    sampleSizeWarning: denom < 10,
    brandMentionRate: makeRate(brandMentions, denom),
    productMentionRate: makeRate(productMentions, denom),
    officialCitationRate: makeRate(officialCitations, denom),
    competitorMentionRate: makeRate(competitorMentions, denom),
    productAccuracyWarningsCount,
    unsupportedClaimsCount,
  };
}
