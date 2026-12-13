import { ProductRecord } from "../types";
import { VALID_AVAILABILITY_VALUES, isValidHttpUrl } from "./approval";

export interface ValidationIssue {
  code: string;
  severity: "error" | "warning";
  category: "schema_structural" | "rich_results" | "data_quality";
  message: string;
  path?: string;
}

export interface JsonLdValidationResult {
  valid: boolean; // true only when zero Schema.org structural errors
  schemaTypes: string[];
  structuralErrors: ValidationIssue[];
  richResultWarnings: ValidationIssue[];
  dataQualityWarnings: ValidationIssue[];
  checkedAt: string;
}

const SUPPORTED_TYPES = new Set([
  "Product",
  "ProductGroup",
  "Offer",
  "Organization",
  "Brand",
  "FAQPage",
  "Question",
  "Answer",
  "MerchantReturnPolicy",
  "OfferShippingDetails",
  "DefinedRegion",
  "MonetaryAmount",
  "QuantitativeValue",
  "PropertyValue",
]);

export function validateProductJsonLd(
  jsonLdString: string,
  product?: ProductRecord
): JsonLdValidationResult {
  const structuralErrors: ValidationIssue[] = [];
  const richResultWarnings: ValidationIssue[] = [];
  const dataQualityWarnings: ValidationIssue[] = [];
  const schemaTypes = new Set<string>();

  // 1. Valid JSON serialization
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(jsonLdString);
  } catch {
    structuralErrors.push({
      code: "INVALID_JSON",
      severity: "error",
      category: "schema_structural",
      message: "Generated JSON-LD is not valid JSON.",
    });
    return {
      valid: false,
      schemaTypes: [],
      structuralErrors,
      richResultWarnings,
      dataQualityWarnings,
      checkedAt: new Date().toISOString(),
    };
  }

  // 2. Valid @context
  if (parsed["@context"] !== "https://schema.org") {
    structuralErrors.push({
      code: "INVALID_CONTEXT",
      severity: "error",
      category: "schema_structural",
      message: "@context must be exactly 'https://schema.org'.",
      path: "@context",
    });
  }

  const graph = Array.isArray(parsed["@graph"])
    ? (parsed["@graph"] as Array<Record<string, unknown>>)
    : [parsed];

  const seenIds = new Set<string>();
  let productNodeCount = 0;
  let productGroupCount = 0;

  const checkOffer = (offer: Record<string, unknown>, pathPrefix: string) => {
    const price = offer.price;
    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
      structuralErrors.push({
        code: "INVALID_OFFER_PRICE",
        severity: "error",
        category: "schema_structural",
        message: "Offer.price must be a positive number.",
        path: `${pathPrefix}.price`,
      });
    }
    const currency = offer.priceCurrency;
    if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
      structuralErrors.push({
        code: "INVALID_CURRENCY",
        severity: "error",
        category: "schema_structural",
        message: "Offer.priceCurrency must be a valid 3-letter ISO-4217 code.",
        path: `${pathPrefix}.priceCurrency`,
      });
    }
    if (offer.url !== undefined && !isValidHttpUrl(offer.url)) {
      structuralErrors.push({
        code: "INVALID_OFFER_URL",
        severity: "error",
        category: "schema_structural",
        message: "Offer.url must be a valid HTTP/HTTPS URL.",
        path: `${pathPrefix}.url`,
      });
    }
    if (offer.availability !== undefined) {
      if (
        !VALID_AVAILABILITY_VALUES.includes(
          offer.availability as (typeof VALID_AVAILABILITY_VALUES)[number]
        )
      ) {
        structuralErrors.push({
          code: "INVALID_AVAILABILITY",
          severity: "error",
          category: "schema_structural",
          message: `Invalid Schema.org availability value: ${String(offer.availability)}`,
          path: `${pathPrefix}.availability`,
        });
      }
    } else {
      richResultWarnings.push({
        code: "MISSING_AVAILABILITY",
        severity: "warning",
        category: "rich_results",
        message: "Offer.availability omitted (inventory unknown or untracked).",
        path: `${pathPrefix}.availability`,
      });
    }
    if (!offer.hasMerchantReturnPolicy) {
      richResultWarnings.push({
        code: "MISSING_RETURN_POLICY",
        severity: "warning",
        category: "rich_results",
        message: "No approved MerchantReturnPolicy attached to Offer.",
        path: `${pathPrefix}.hasMerchantReturnPolicy`,
      });
    }
    if (!offer.shippingDetails) {
      richResultWarnings.push({
        code: "MISSING_SHIPPING_DETAILS",
        severity: "warning",
        category: "rich_results",
        message: "No approved OfferShippingDetails attached to Offer.",
        path: `${pathPrefix}.shippingDetails`,
      });
    }
  };

  const checkProductEntity = (node: Record<string, unknown>, pathPrefix: string) => {
    if (typeof node.name !== "string" || !node.name.trim()) {
      structuralErrors.push({
        code: "MISSING_PRODUCT_NAME",
        severity: "error",
        category: "schema_structural",
        message: "Product.name is required.",
        path: `${pathPrefix}.name`,
      });
    }
    if (node.url !== undefined && !isValidHttpUrl(node.url)) {
      structuralErrors.push({
        code: "INVALID_PRODUCT_URL",
        severity: "error",
        category: "schema_structural",
        message: "Product.url must be a valid HTTP/HTTPS URL.",
        path: `${pathPrefix}.url`,
      });
    }
    if (node.image !== undefined) {
      const imgs = Array.isArray(node.image) ? node.image : [node.image];
      for (const img of imgs) {
        if (!isValidHttpUrl(img)) {
          structuralErrors.push({
            code: "INVALID_IMAGE_URL",
            severity: "error",
            category: "schema_structural",
            message: `Invalid Product.image URL: ${String(img)}`,
            path: `${pathPrefix}.image`,
          });
        }
      }
    } else {
      richResultWarnings.push({
        code: "MISSING_IMAGE",
        severity: "warning",
        category: "rich_results",
        message: "Product.image is recommended for Google Rich Results.",
        path: `${pathPrefix}.image`,
      });
    }

    if (!node.description || (typeof node.description === "string" && !node.description.trim())) {
      dataQualityWarnings.push({
        code: "MISSING_DESCRIPTION",
        severity: "warning",
        category: "data_quality",
        message: "Product description is missing.",
        path: `${pathPrefix}.description`,
      });
    }

    if (!node.gtin) {
      richResultWarnings.push({
        code: "MISSING_GTIN",
        severity: "warning",
        category: "rich_results",
        message: "No verified GTIN present (add barcode in Shopify & verify to improve eligibility).",
        path: `${pathPrefix}.gtin`,
      });
    }

    if (node.offers && typeof node.offers === "object") {
      checkOffer(node.offers as Record<string, unknown>, `${pathPrefix}.offers`);
    } else {
      richResultWarnings.push({
        code: "MISSING_OFFER",
        severity: "warning",
        category: "rich_results",
        message: "Offer omitted because required price/currency data is missing.",
        path: `${pathPrefix}.offers`,
      });
    }
  };

  for (let i = 0; i < graph.length; i++) {
    const node = graph[i];
    const type = node["@type"];
    if (typeof type !== "string" || !SUPPORTED_TYPES.has(type)) {
      structuralErrors.push({
        code: "UNSUPPORTED_TYPE",
        severity: "error",
        category: "schema_structural",
        message: `Unsupported or missing @type: ${String(type)}`,
        path: `@graph[${i}].@type`,
      });
      continue;
    }
    schemaTypes.add(type);

    const id = node["@id"];
    if (typeof id === "string" && id.trim()) {
      if (seenIds.has(id)) {
        structuralErrors.push({
          code: "DUPLICATE_ID",
          severity: "error",
          category: "schema_structural",
          message: `Duplicate @id detected: ${id}`,
          path: `@graph[${i}].@id`,
        });
      }
      seenIds.add(id);
    }

    if (type === "Product") {
      productNodeCount++;
      checkProductEntity(node, `@graph[${i}]`);
    } else if (type === "ProductGroup") {
      productGroupCount++;
      const variants = Array.isArray(node.hasVariant)
        ? (node.hasVariant as Array<Record<string, unknown>>)
        : [];
      if (variants.length === 0) {
        structuralErrors.push({
          code: "EMPTY_PRODUCT_GROUP",
          severity: "error",
          category: "schema_structural",
          message: "ProductGroup must include at least one variant in hasVariant.",
          path: `@graph[${i}].hasVariant`,
        });
      }
      for (let v = 0; v < variants.length; v++) {
        const variant = variants[v];
        const vId = variant["@id"];
        if (typeof vId === "string" && vId.trim()) {
          if (seenIds.has(vId)) {
            structuralErrors.push({
              code: "DUPLICATE_VARIANT_ID",
              severity: "error",
              category: "schema_structural",
              message: `Duplicate variant @id detected: ${vId}`,
              path: `@graph[${i}].hasVariant[${v}].@id`,
            });
          }
          seenIds.add(vId);
        }
        schemaTypes.add("Product");
        checkProductEntity(variant, `@graph[${i}].hasVariant[${v}]`);
      }
    }
  }

  if (productNodeCount > 1) {
    structuralErrors.push({
      code: "DUPLICATE_PRODUCT_SCHEMA",
      severity: "error",
      category: "schema_structural",
      message: `Found ${productNodeCount} top-level Product nodes; use a single Product or ProductGroup.`,
    });
  }

  if (productNodeCount > 0 && productGroupCount > 0) {
    structuralErrors.push({
      code: "CONFLICTING_PRODUCT_TYPES",
      severity: "error",
      category: "schema_structural",
      message: "Do not emit both a top-level Product and a ProductGroup for the same page.",
    });
  }

  // Unapproved knowledge leakage check
  if (product && product.knowledge?.approvedForDistribution !== true) {
    if (schemaTypes.has("FAQPage")) {
      structuralErrors.push({
        code: "UNAPPROVED_FAQ_LEAK",
        severity: "error",
        category: "schema_structural",
        message: "FAQPage schema emitted for a product not approved for distribution.",
      });
    }
    dataQualityWarnings.push({
      code: "NOT_APPROVED_FOR_DISTRIBUTION",
      severity: "warning",
      category: "data_quality",
      message:
        "Product is not yet approved for distribution; restricted claims, FAQs, and attributes are withheld.",
    });
  }

  return {
    valid: structuralErrors.length === 0,
    schemaTypes: Array.from(schemaTypes),
    structuralErrors,
    richResultWarnings,
    dataQualityWarnings,
    checkedAt: new Date().toISOString(),
  };
}
