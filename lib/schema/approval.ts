import {
  BrandPolicies,
  KnowledgeFact,
  PolicyEntry,
  ProductRecord,
} from "../types";

export const VALID_AVAILABILITY_VALUES = [
  "https://schema.org/InStock",
  "https://schema.org/OutOfStock",
  "https://schema.org/PreOrder",
  "https://schema.org/BackOrder",
  "https://schema.org/Discontinued",
  "https://schema.org/LimitedAvailability",
] as const;

export function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isProductApprovedForDistribution(product: ProductRecord): boolean {
  return product.knowledge?.approvedForDistribution === true;
}

/**
 * Deterministic central helper: determines whether a restricted knowledge fact
 * (claims, ingredients, benefits, certifications, GTIN, etc.) may be emitted
 * in public structured data.
 */
export function canPublishFact<T>(
  fact: KnowledgeFact<T> | undefined,
  product: ProductRecord
): boolean {
  if (!fact) return false;
  if (!isProductApprovedForDistribution(product)) return false;
  if (fact.status !== "verified") return false;
  if (fact.sourceType === "ai_generated" && fact.status !== "verified") {
    return false;
  }
  const v = fact.value;
  if (v === null || v === undefined) return false;
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.keys(v as Record<string, unknown>).length > 0;
  return true;
}

/**
 * Public Shopify catalog facts (title, canonical URL, image, SKU, price)
 * remain eligible unless explicitly rejected.
 */
export function canPublishPublicCatalogFact<T>(
  fact: KnowledgeFact<T> | undefined,
  fallbackValue: T
): { allowed: boolean; value: T | undefined } {
  if (fact?.status === "rejected") {
    return { allowed: false, value: undefined };
  }
  const candidate = fact?.value !== undefined ? fact.value : fallbackValue;
  if (candidate === null || candidate === undefined) {
    return { allowed: false, value: undefined };
  }
  if (typeof candidate === "string" && !candidate.trim()) {
    return { allowed: false, value: undefined };
  }
  if (Array.isArray(candidate) && candidate.length === 0) {
    return { allowed: false, value: undefined };
  }
  return { allowed: true, value: candidate };
}

export function canPublishPolicy(
  policies: BrandPolicies | undefined,
  key: keyof BrandPolicies
): PolicyEntry | null {
  if (!policies) return null;
  const entry = policies[key];
  if (!entry || !entry.approved || !entry.value?.trim()) return null;
  return entry;
}

export function canPublishFaq(
  product: ProductRecord,
  options: { faqsVisibleOnPage?: boolean } = {}
): boolean {
  if (!isProductApprovedForDistribution(product)) return false;
  if (!product.faqs || product.faqs.length === 0) return false;
  if (product.knowledge?.faqVerification !== "verified") return false;
  // Never emit FAQPage schema unless FAQs are confirmed visible on the public page
  if (options.faqsVisibleOnPage !== true) return false;
  return true;
}

/**
 * Resolves Schema.org availability across all 4 inventory tracking states:
 * 1. Tracked + qty > 0 -> InStock
 * 2. Tracked + qty <= 0 -> PreOrder/BackOrder if policy CONTINUE, else OutOfStock
 * 3. Not tracked (inventoryTracked === false) -> undefined (omit availability)
 * 4. Unavailable/unknown -> undefined (never guess from missing data)
 */
export function resolveAvailability(input: {
  inventoryQty?: number | null;
  inStock?: boolean | null;
  inventoryTracked?: boolean | null;
  inventoryPolicy?: string | null;
}): (typeof VALID_AVAILABILITY_VALUES)[number] | undefined {
  if (input.inventoryTracked === false) {
    return undefined;
  }
  if (input.inventoryTracked === true) {
    if (typeof input.inventoryQty === "number" && Number.isFinite(input.inventoryQty)) {
      if (input.inventoryQty > 0) return "https://schema.org/InStock";
      if (input.inventoryPolicy === "CONTINUE") return "https://schema.org/BackOrder";
      return "https://schema.org/OutOfStock";
    }
    return undefined;
  }
  // Tracking status unknown: only emit if explicit boolean provided and qty is a real finite number
  if (typeof input.inventoryQty === "number" && Number.isFinite(input.inventoryQty)) {
    if (input.inventoryQty > 0) return "https://schema.org/InStock";
    if (input.inventoryQty === 0) return "https://schema.org/OutOfStock";
  }
  if (typeof input.inStock === "boolean") {
    return input.inStock
      ? "https://schema.org/InStock"
      : "https://schema.org/OutOfStock";
  }
  return undefined;
}
