import { BrandProfile, BrandSettings, ProductRecord } from "../types";
import {
  canPublishFact,
  canPublishPolicy,
  isProductApprovedForDistribution,
  isValidHttpUrl,
  resolveAvailability,
} from "../schema/approval";
import { FeedBuildResult, FeedIssue, isValidGtin, isValidIsoCurrency } from "./shared";

export interface OpenAiFeedOptions {
  targetCountries?: string[];
  storeCountry?: string;
  currency?: string;
}

const SUPPORTED_TARGET_COUNTRIES = new Set(["US"]);

function mapOpenAiAvailability(
  schemaAvail: string | undefined
): "in_stock" | "out_of_stock" | "preorder" | "backorder" | "unknown" {
  if (schemaAvail === "https://schema.org/InStock") return "in_stock";
  if (schemaAvail === "https://schema.org/OutOfStock") return "out_of_stock";
  if (schemaAvail === "https://schema.org/PreOrder") return "preorder";
  if (schemaAvail === "https://schema.org/BackOrder") return "backorder";
  return "unknown";
}

export function buildOpenAiDiscoveryFeed(
  products: ProductRecord[],
  settings: BrandSettings,
  brandProfile?: BrandProfile,
  options: OpenAiFeedOptions = {}
): FeedBuildResult {
  const generatedAt = new Date().toISOString();
  const storeCountry = (options.storeCountry || settings.country || "IN").toUpperCase();
  const targetCountries =
    options.targetCountries && options.targetCountries.length > 0
      ? options.targetCountries.map((c) => c.toUpperCase())
      : [storeCountry];
  const currency = (options.currency || settings.currency || "INR").toUpperCase();

  const issues: FeedIssue[] = [];
  const seenItemIds = new Set<string>();
  const records: Array<Record<string, unknown>> = [];

  let excludedUnapprovedRecords = 0;
  let blockedRecords = 0;

  // Honest market eligibility check — do NOT silently substitute US or fabricate identity
  const unsupportedTargets = targetCountries.filter(
    (c) => !SUPPORTED_TARGET_COUNTRIES.has(c)
  );
  const marketEligibilityWarning =
    unsupportedTargets.length > 0
      ? `Market eligibility warning: Target country (${unsupportedTargets.join(", ")}) may not be eligible under OpenAI's currently listed Stable Product Discovery feed markets. Confirm official onboarding eligibility before submitting.`
      : undefined;

  if (marketEligibilityWarning) {
    issues.push({
      productId: "_feed",
      field: "target_countries",
      code: "UNSUPPORTED_TARGET_COUNTRY",
      severity: "warning",
      message: marketEligibilityWarning,
    });
  }

  if (!isValidIsoCurrency(currency)) {
    issues.push({
      productId: "_feed",
      field: "currency",
      code: "INVALID_CURRENCY",
      severity: "error",
      message: `Invalid ISO-4217 currency code: ${currency}`,
    });
  }

  const sellerName =
    brandProfile?.officialName?.trim() || settings.brandName?.trim() || "";
  const sellerUrl = isValidHttpUrl(brandProfile?.websiteUrl)
    ? brandProfile!.websiteUrl
    : isValidHttpUrl(settings.storefrontUrl)
    ? settings.storefrontUrl
    : undefined;
  const approvedReturnPolicy = canPublishPolicy(brandProfile?.policies, "returns");

  if (!sellerName) {
    issues.push({
      productId: "_feed",
      field: "seller_name",
      code: "MISSING_SELLER_NAME",
      severity: "error",
      message: "Official brand / seller_name is required for OpenAI discovery feed.",
    });
  }

  for (const product of products) {
    if (!isProductApprovedForDistribution(product)) {
      excludedUnapprovedRecords++;
      continue;
    }

    const k = product.knowledge;
    const baseUrl = (
      brandProfile?.websiteUrl ||
      settings.storefrontUrl ||
      ""
    ).replace(/\/$/, "");
    const canonicalBase =
      product.canonicalUrl ||
      k?.canonicalUrl.value ||
      (isValidHttpUrl(baseUrl) && product.handle
        ? `${baseUrl}/products/${product.handle}`
        : "");

    const verifiedBrand =
      canPublishFact(k?.brand, product) && k?.brand.value
        ? k.brand.value.trim()
        : product.vendor?.trim() || "";
    const verifiedDescription =
      canPublishFact(k?.description, product) && k?.description.value
        ? k.description.value.trim()
        : "";
    const imageUrl =
      k?.images.status === "verified" && k.images.value[0]
        ? k.images.value[0]
        : product.imageUrl || "";

    const variants =
      product.variants && product.variants.length > 0
        ? product.variants
        : [
            {
              id: product.shopifyId || product.id,
              title: "Default Title",
              sku: product.sku,
              price: product.price,
              compareAtPrice: product.compareAtPrice,
              barcode: product.gtin,
              inventoryQty: product.inventoryQty,
              inStock: product.inStock,
              inventoryTracked: true,
              inventoryPolicy: "DENY",
            },
          ];

    const hasVariations = variants.length > 1;
    const groupId = hasVariations
      ? product.shopifyId.split("/").pop() || product.id
      : undefined;

    for (const variant of variants) {
      const itemId =
        variant.sku?.trim() ||
        variant.id.split("/").pop() ||
        product.sku ||
        product.id;
      const vSuffix = variant.id.split("/").pop() || itemId;
      const url =
        hasVariations && isValidHttpUrl(canonicalBase)
          ? `${canonicalBase}?variant=${encodeURIComponent(vSuffix)}`
          : canonicalBase;
      const title =
        hasVariations && variant.title && variant.title !== "Default Title"
          ? `${product.title} - ${variant.title}`
          : product.title;

      let recordBlocked = false;

      if (seenItemIds.has(itemId)) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "item_id",
          code: "DUPLICATE_ITEM_ID",
          severity: "error",
          message: `Duplicate item_id detected: ${itemId}`,
        });
        recordBlocked = true;
      } else {
        seenItemIds.add(itemId);
      }

      if (!sellerName) recordBlocked = true;
      if (!verifiedBrand) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "brand",
          code: "MISSING_BRAND",
          severity: "error",
          message: "Missing required brand.",
        });
        recordBlocked = true;
      }
      if (!verifiedDescription) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "description",
          code: "MISSING_VERIFIED_DESCRIPTION",
          severity: "error",
          message: "Missing verified product description.",
        });
        recordBlocked = true;
      }
      if (!isValidHttpUrl(url)) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "url",
          code: "INVALID_URL",
          severity: "error",
          message: `Invalid product URL: ${url || "(empty)"}`,
        });
        recordBlocked = true;
      }
      if (!isValidHttpUrl(imageUrl)) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "image_url",
          code: "INVALID_IMAGE_URL",
          severity: "error",
          message: `Invalid image URL: ${imageUrl || "(empty)"}`,
        });
        recordBlocked = true;
      }
      if (
        typeof variant.price !== "number" ||
        !Number.isFinite(variant.price) ||
        variant.price <= 0
      ) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "price",
          code: "INVALID_PRICE",
          severity: "error",
          message: "Missing or non-positive variant price.",
        });
        recordBlocked = true;
      }

      const verifiedGtin =
        canPublishFact(k?.gtin, product) && k?.gtin.value
          ? k.gtin.value.trim()
          : "";
      if (verifiedGtin && !isValidGtin(verifiedGtin)) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "gtin",
          code: "INVALID_GTIN",
          severity: "error",
          message: `Invalid GTIN check digit or format: ${verifiedGtin}`,
        });
        recordBlocked = true;
      }

      if (recordBlocked) {
        blockedRecords++;
        continue;
      }

      const avail = mapOpenAiAvailability(
        resolveAvailability({
          inventoryQty: variant.inventoryQty,
          inStock: variant.inStock,
          inventoryTracked: variant.inventoryTracked,
          inventoryPolicy: variant.inventoryPolicy,
        })
      );

      const hasSale =
        typeof variant.compareAtPrice === "number" &&
        variant.compareAtPrice > variant.price;

      // Discovery-only Stable record (NO Ads or checkout fields!)
      const record: Record<string, unknown> = {
        item_id: itemId,
        title,
        description: verifiedDescription,
        url,
        brand: verifiedBrand,
        seller_name: sellerName,
        image_url: imageUrl,
        availability: avail,
        price: hasSale
          ? `${variant.compareAtPrice!.toFixed(2)} ${currency}`
          : `${variant.price.toFixed(2)} ${currency}`,
        target_countries: targetCountries,
        store_country: storeCountry,
      };

      if (hasSale) {
        record.sale_price = `${variant.price.toFixed(2)} ${currency}`;
      }
      if (verifiedGtin) {
        record.gtin = verifiedGtin;
      }
      if (groupId) {
        record.group_id = groupId;
        record.listing_has_variations = true;
        if (variant.title && variant.title !== "Default Title") {
          record.variant_dict = { option: variant.title };
        }
      }
      if (sellerUrl) {
        record.seller_url = sellerUrl;
      }
      if (approvedReturnPolicy) {
        record.accepts_returns = true;
        if (isValidHttpUrl(brandProfile?.returnPolicyUrl)) {
          record.return_policy = brandProfile!.returnPolicyUrl;
        }
      }

      records.push(record);
    }
  }

  const errorsCount = issues.filter((i) => i.severity === "error").length;
  const warningsCount = issues.filter((i) => i.severity === "warning").length;

  return {
    platform: "openai_discovery",
    format: "jsonl",
    schemaVersion: "openai-product-discovery-stable",
    content: records.map((r) => JSON.stringify(r)).join("\n"),
    generatedAt,
    marketEligibilityWarning,
    summary: {
      totalProductsConsidered: products.length,
      exportableRecords: records.length,
      blockedRecords,
      excludedUnapprovedRecords,
      warningsCount,
      errorsCount,
      valid: errorsCount === 0 && records.length > 0 && unsupportedTargets.length === 0,
      issues,
    },
  };
}
