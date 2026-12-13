import { BrandProfile, BrandSettings, ProductRecord } from "../types";
import {
  canPublishFact,
  canPublishPolicy,
  isProductApprovedForDistribution,
  isValidHttpUrl,
  resolveAvailability,
} from "../schema/approval";
import {
  FeedBuildResult,
  FeedIssue,
  escapeCsvCell,
  escapeTsvCell,
  isValidGtin,
  isValidIsoCurrency,
} from "./shared";

export interface GoogleFeedOptions {
  country?: string;
  language?: string;
  currency?: string;
  format?: "tsv" | "csv";
}

const GOOGLE_HEADERS = [
  "id",
  "title",
  "description",
  "link",
  "image_link",
  "availability",
  "price",
  "sale_price",
  "brand",
  "gtin",
  "condition",
  "item_group_id",
  "product_type",
  "identifier_exists",
] as const;

function mapGoogleAvailability(
  schemaAvail: string | undefined
): "in_stock" | "out_of_stock" | "backorder" | "preorder" | null {
  if (schemaAvail === "https://schema.org/InStock") return "in_stock";
  if (schemaAvail === "https://schema.org/OutOfStock") return "out_of_stock";
  if (schemaAvail === "https://schema.org/BackOrder") return "backorder";
  if (schemaAvail === "https://schema.org/PreOrder") return "preorder";
  return null;
}

export function buildGoogleMerchantFeed(
  products: ProductRecord[],
  settings: BrandSettings,
  brandProfile?: BrandProfile,
  options: GoogleFeedOptions = {}
): FeedBuildResult {
  const generatedAt = new Date().toISOString();
  const format = options.format === "csv" ? "csv" : "tsv";
  const currency = (options.currency || settings.currency || "INR").toUpperCase();
  const country = (options.country || settings.country || "IN").toUpperCase();
  const issues: FeedIssue[] = [];
  const seenIds = new Set<string>();
  const rows: Array<Record<(typeof GOOGLE_HEADERS)[number], string>> = [];

  let excludedUnapprovedRecords = 0;
  let blockedRecords = 0;

  if (!isValidIsoCurrency(currency)) {
    issues.push({
      productId: "_feed",
      field: "currency",
      code: "INVALID_CURRENCY",
      severity: "error",
      message: `Invalid ISO-4217 currency code: ${currency}`,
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

    const imageLink =
      k?.images.status === "verified" && k.images.value[0]
        ? k.images.value[0]
        : product.imageUrl || "";

    const shippingApproved = Boolean(canPublishPolicy(brandProfile?.policies, "shipping"));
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

    const hasMultipleVariants = variants.length > 1;
    const itemGroupId = hasMultipleVariants
      ? product.shopifyId.split("/").pop() || product.id
      : "";

    for (const variant of variants) {
      const id =
        variant.sku?.trim() ||
        variant.id.split("/").pop() ||
        product.sku ||
        product.id;
      const vSuffix = variant.id.split("/").pop() || id;
      const link = hasMultipleVariants && isValidHttpUrl(canonicalBase)
        ? `${canonicalBase}?variant=${encodeURIComponent(vSuffix)}`
        : canonicalBase;
      const title =
        hasMultipleVariants && variant.title && variant.title !== "Default Title"
          ? `${product.title} - ${variant.title}`
          : product.title;

      let recordBlocked = false;

      if (seenIds.has(id)) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "id",
          code: "DUPLICATE_ID",
          severity: "error",
          message: `Duplicate Google Merchant id detected: ${id}`,
        });
        recordBlocked = true;
      } else {
        seenIds.add(id);
      }

      if (!title.trim()) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "title",
          code: "MISSING_TITLE",
          severity: "error",
          message: "Missing required title.",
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

      if (!isValidHttpUrl(link)) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "link",
          code: "INVALID_LINK",
          severity: "error",
          message: `Invalid product URL: ${link || "(empty)"}`,
        });
        recordBlocked = true;
      }

      if (!isValidHttpUrl(imageLink)) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "image_link",
          code: "INVALID_IMAGE_LINK",
          severity: "error",
          message: `Invalid image URL: ${imageLink || "(empty)"}`,
        });
        recordBlocked = true;
      }

      const rawPrice = variant.price;
      const compareAt = variant.compareAtPrice;
      if (typeof rawPrice !== "number" || !Number.isFinite(rawPrice) || rawPrice <= 0) {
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

      let priceStr = "";
      let salePriceStr = "";
      if (rawPrice > 0) {
        if (compareAt && compareAt > rawPrice) {
          priceStr = `${compareAt.toFixed(2)} ${currency}`;
          salePriceStr = `${rawPrice.toFixed(2)} ${currency}`;
        } else {
          priceStr = `${rawPrice.toFixed(2)} ${currency}`;
        }
      }

      const availSchema = resolveAvailability({
        inventoryQty: variant.inventoryQty,
        inStock: variant.inStock,
        inventoryTracked: variant.inventoryTracked,
        inventoryPolicy: variant.inventoryPolicy,
      });
      const googleAvail = mapGoogleAvailability(availSchema);
      if (!googleAvail) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "availability",
          code: "UNKNOWN_AVAILABILITY",
          severity: "error",
          message:
            "Availability is unknown or inventory is untracked; cannot safely emit availability.",
        });
        recordBlocked = true;
      }

      if (!verifiedBrand) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "brand",
          code: "MISSING_BRAND",
          severity: "warning",
          message: "No verified brand/vendor available.",
        });
      }

      let gtin = "";
      const verifiedGtin =
        canPublishFact(k?.gtin, product) && k?.gtin.value
          ? k.gtin.value.trim()
          : "";
      if (verifiedGtin) {
        if (!isValidGtin(verifiedGtin)) {
          issues.push({
            productId: product.id,
            variantId: variant.id,
            field: "gtin",
            code: "INVALID_GTIN",
            severity: "error",
            message: `Invalid GTIN check digit or format: ${verifiedGtin}`,
          });
          recordBlocked = true;
        } else {
          gtin = verifiedGtin;
        }
      } else {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "gtin",
          code: "MISSING_GTIN",
          severity: "warning",
          message: "No verified GTIN present; setting identifier_exists=no.",
        });
      }

      if (!shippingApproved) {
        issues.push({
          productId: product.id,
          variantId: variant.id,
          field: "shipping",
          code: "SHIPPING_NOT_APPROVED",
          severity: "warning",
          message: "Shipping policy not approved; configure shipping in Google Merchant Center.",
        });
      }

      if (recordBlocked) {
        blockedRecords++;
        continue;
      }

      rows.push({
        id,
        title: title.slice(0, 150),
        description: verifiedDescription.slice(0, 5000),
        link,
        image_link: imageLink,
        availability: googleAvail!,
        price: priceStr,
        sale_price: salePriceStr,
        brand: verifiedBrand,
        gtin,
        condition: "new",
        item_group_id: itemGroupId,
        product_type:
          product.category && product.category !== "Uncategorized"
            ? product.category
            : "",
        identifier_exists: gtin ? "yes" : "no",
      });
    }
  }

  const sep = format === "csv" ? "," : "\t";
  const esc = format === "csv" ? escapeCsvCell : escapeTsvCell;
  const serializedRows = [
    GOOGLE_HEADERS.join(sep),
    ...rows.map((r) => GOOGLE_HEADERS.map((h) => esc(r[h])).join(sep)),
  ];

  const errorsCount = issues.filter((i) => i.severity === "error").length;
  const warningsCount = issues.filter((i) => i.severity === "warning").length;

  return {
    platform: "google_merchant",
    format,
    schemaVersion: `google-merchant-v2025 (${country}/${currency})`,
    content: serializedRows.join("\n"),
    generatedAt,
    summary: {
      totalProductsConsidered: products.length,
      exportableRecords: rows.length,
      blockedRecords,
      excludedUnapprovedRecords,
      warningsCount,
      errorsCount,
      valid: errorsCount === 0 && rows.length > 0,
      issues,
    },
  };
}
