import {
  BrandProfile,
  BrandSettings,
  ProductRecord,
  ProductVariant,
} from "../types";
import {
  canPublishFact,
  canPublishFaq,
  canPublishPolicy,
  canPublishPublicCatalogFact,
  isProductApprovedForDistribution,
  isValidHttpUrl,
  resolveAvailability,
} from "./approval";
import { JsonLdValidationResult, validateProductJsonLd } from "./validator";

export interface ProductJsonLdOptions {
  /** Only emit FAQPage when FAQs are confirmed visible on the public page. */
  faqsVisibleOnPage?: boolean;
  /** Optional explicit flag when inventory tracking is known to be disabled. */
  inventoryTracked?: boolean;
}

export interface ProductJsonLdBuildResult {
  jsonLd: string;
  schemaTypes: string[];
  validation: JsonLdValidationResult;
  generatedAt: string;
  lastSyncAt: string | null;
  approvedForDistribution: boolean;
}

function buildOffer(params: {
  price: number | undefined;
  currency: string;
  productUrl: string | undefined;
  availability: string | undefined;
  sellerName: string | undefined;
  shippingPolicyApproved: boolean;
  returnPolicyApproved: boolean;
  settings: BrandSettings;
  organizationId: string;
  returnPolicyId: string;
}): Record<string, unknown> | undefined {
  if (
    typeof params.price !== "number" ||
    !Number.isFinite(params.price) ||
    params.price <= 0 ||
    !/^[A-Z]{3}$/.test(params.currency)
  ) {
    // Do not fabricate an Offer when required price/currency is missing
    return undefined;
  }

  const offer: Record<string, unknown> = {
    "@type": "Offer",
    priceCurrency: params.currency,
    price: params.price,
    itemCondition: "https://schema.org/NewCondition",
  };

  if (isValidHttpUrl(params.productUrl)) {
    offer.url = params.productUrl;
  }
  if (params.availability) {
    offer.availability = params.availability;
  }
  if (params.sellerName) {
    offer.seller = { "@id": params.organizationId };
  }
  if (params.returnPolicyApproved) {
    offer.hasMerchantReturnPolicy = { "@id": params.returnPolicyId };
  }
  if (params.shippingPolicyApproved) {
    offer.shippingDetails = {
      "@type": "OfferShippingDetails",
      shippingDestination: {
        "@type": "DefinedRegion",
        addressCountry: params.settings.country,
      },
    };
  }

  return offer;
}

function deduplicateVariants(variants: ProductVariant[]): ProductVariant[] {
  const seen = new Set<string>();
  const unique: ProductVariant[] = [];
  for (const v of variants) {
    const key = v.id || v.sku;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(v);
  }
  return unique;
}

export function buildProductJsonLdResult(
  product: ProductRecord,
  settings: BrandSettings,
  brandProfile?: BrandProfile,
  options: ProductJsonLdOptions = {}
): ProductJsonLdBuildResult {
  const generatedAt = new Date().toISOString();
  const k = product.knowledge;
  const approvedForDistribution = isProductApprovedForDistribution(product);
  const policies = brandProfile?.policies;

  const baseUrlRaw = (
    brandProfile?.websiteUrl ||
    settings.storefrontUrl ||
    (settings.shopifyDomain ? `https://${settings.shopifyDomain}` : "")
  ).replace(/\/$/, "");
  const baseUrlValid = isValidHttpUrl(baseUrlRaw);

  const canonicalCandidate =
    product.canonicalUrl ||
    k?.canonicalUrl.value ||
    (baseUrlValid && product.handle ? `${baseUrlRaw}/products/${product.handle}` : "");
  const canonicalUrl = isValidHttpUrl(canonicalCandidate)
    ? canonicalCandidate
    : undefined;

  const organizationId = baseUrlValid ? `${baseUrlRaw}/#organization` : "#organization";
  const returnPolicyId = baseUrlValid
    ? `${baseUrlRaw}/#return-policy`
    : "#return-policy";

  const shippingPolicy = canPublishPolicy(policies, "shipping");
  const returnPolicy = canPublishPolicy(policies, "returns");
  const contactPolicy = canPublishPolicy(policies, "contact");

  // Brand name: use actual product vendor/brand, NEVER blindly invent store name
  const verifiedBrand =
    (k?.brand && k.brand.status !== "rejected" && k.brand.value?.trim()) ||
    product.vendor?.trim() ||
    undefined;

  const titleCheck = canPublishPublicCatalogFact(k?.title, product.title);
  const descCheck = canPublishPublicCatalogFact(
    k?.description,
    product.description
  );
  const imageCheck = canPublishPublicCatalogFact(
    k?.images,
    product.imageUrl ? [product.imageUrl] : []
  );
  const validImages = (imageCheck.value || []).filter((u) => isValidHttpUrl(u));

  // Restricted attributes — ONLY included when product is approved AND fact is verified
  const additionalProperty: Array<Record<string, unknown>> = [];

  if (canPublishFact(k?.ingredients, product)) {
    additionalProperty.push({
      "@type": "PropertyValue",
      name: "Ingredients",
      value: k!.ingredients.value.join(", "),
    });
  }
  if (canPublishFact(k?.benefits, product)) {
    additionalProperty.push({
      "@type": "PropertyValue",
      name: "Benefits",
      value: k!.benefits.value.join(", "),
    });
  }
  if (canPublishFact(k?.certifications, product)) {
    additionalProperty.push({
      "@type": "PropertyValue",
      name: "Certifications",
      value: k!.certifications.value.join(", "),
    });
  }
  if (canPublishFact(k?.intendedUsage, product)) {
    additionalProperty.push({
      "@type": "PropertyValue",
      name: "Intended Usage",
      value: k!.intendedUsage.value,
    });
  }
  if (canPublishFact(k?.usageInstructions, product)) {
    additionalProperty.push({
      "@type": "PropertyValue",
      name: "Usage Instructions",
      value: k!.usageInstructions.value,
    });
  }
  if (approvedForDistribution && k?.claims?.length) {
    const verifiedClaims = k.claims.filter(
      (c) => c.status === "verified" && c.statement.trim()
    );
    for (const claim of verifiedClaims) {
      additionalProperty.push({
        "@type": "PropertyValue",
        name: "Verified Claim",
        value: claim.statement,
      });
    }
  }

  const graph: Array<Record<string, unknown>> = [];

  // Organization entity (only using real/approved brand profile fields)
  const orgName =
    brandProfile?.officialName?.trim() || settings.brandName?.trim() || "";
  if (orgName) {
    const orgNode: Record<string, unknown> = {
      "@type": "Organization",
      "@id": organizationId,
      name: orgName,
    };
    if (baseUrlValid) orgNode.url = baseUrlRaw;
    if (brandProfile?.description?.trim()) {
      orgNode.description = brandProfile.description.trim();
    }
    if (isValidHttpUrl(brandProfile?.logoUrl)) {
      orgNode.logo = brandProfile!.logoUrl;
    }
    if (contactPolicy && brandProfile?.contactEmail?.trim()) {
      orgNode.email = brandProfile.contactEmail.trim();
    }
    const socials = Object.values(brandProfile?.socialLinks || {}).filter((u) =>
      isValidHttpUrl(u)
    );
    if (socials.length > 0) {
      orgNode.sameAs = socials;
    }
    graph.push(orgNode);
  }

  // Return Policy entity (ONLY when explicitly approved in Brand Policies)
  if (returnPolicy) {
    const rpNode: Record<string, unknown> = {
      "@type": "MerchantReturnPolicy",
      "@id": returnPolicyId,
      applicableCountry: settings.country,
    };
    if (isValidHttpUrl(brandProfile?.returnPolicyUrl)) {
      rpNode.merchantReturnLink = brandProfile!.returnPolicyUrl;
    }
    const dayMatch = returnPolicy.value.match(/(\d+)\s*-?\s*day/i);
    if (dayMatch) {
      rpNode.returnPolicyCategory =
        "https://schema.org/MerchantReturnFiniteReturnWindow";
      rpNode.merchantReturnDays = Number(dayMatch[1]);
    }
    graph.push(rpNode);
  }

  const uniqueVariants = deduplicateVariants(product.variants || []);
  const hasMultiVariants = uniqueVariants.length > 1;
  const currency = (settings.currency || "INR").toUpperCase();

  if (hasMultiVariants) {
    const groupNode: Record<string, unknown> = {
      "@type": "ProductGroup",
      "@id": canonicalUrl ? `${canonicalUrl}#product-group` : `#product-group-${product.id}`,
      productGroupID: product.shopifyId || product.id,
      name: titleCheck.value || product.title,
    };
    if (canonicalUrl) groupNode.url = canonicalUrl;
    if (descCheck.value) groupNode.description = descCheck.value;
    if (verifiedBrand) {
      groupNode.brand = { "@type": "Brand", name: verifiedBrand };
    }
    if (product.category && product.category !== "Uncategorized") {
      groupNode.category = product.category;
    }
    if (additionalProperty.length > 0) {
      groupNode.additionalProperty = additionalProperty;
    }

    groupNode.hasVariant = uniqueVariants.map((variant, idx) => {
      const vSuffix = variant.id.split("/").pop() || variant.sku || String(idx + 1);
      const vUrl = canonicalUrl
        ? `${canonicalUrl}?variant=${encodeURIComponent(vSuffix)}`
        : undefined;
      const vAvail = resolveAvailability({
        inventoryQty: variant.inventoryQty,
        inStock: variant.inStock,
        inventoryTracked:
          options.inventoryTracked !== undefined
            ? options.inventoryTracked
            : variant.inventoryTracked,
        inventoryPolicy: variant.inventoryPolicy,
      });
      const vOffer = buildOffer({
        price: variant.price,
        currency,
        productUrl: vUrl,
        availability: vAvail,
        sellerName: orgName || undefined,
        shippingPolicyApproved: Boolean(shippingPolicy),
        returnPolicyApproved: Boolean(returnPolicy),
        settings,
        organizationId,
        returnPolicyId,
      });

      const variantNode: Record<string, unknown> = {
        "@type": "Product",
        "@id": canonicalUrl
          ? `${canonicalUrl}#variant-${vSuffix}`
          : `#variant-${product.id}-${vSuffix}`,
        name:
          variant.title && variant.title !== "Default Title"
            ? `${titleCheck.value || product.title} — ${variant.title}`
            : titleCheck.value || product.title,
      };
      if (variant.sku) variantNode.sku = variant.sku;
      if (validImages.length > 0) variantNode.image = validImages;
      if (vUrl) variantNode.url = vUrl;
      if (descCheck.value) variantNode.description = descCheck.value;
      if (verifiedBrand) {
        variantNode.brand = { "@type": "Brand", name: verifiedBrand };
      }
      if (
        variant.barcode &&
        approvedForDistribution &&
        k?.gtin.status === "verified" &&
        k.gtin.value === variant.barcode
      ) {
        variantNode.gtin = variant.barcode;
      }
      if (vOffer) variantNode.offers = vOffer;
      return variantNode;
    });

    graph.push(groupNode);
  } else {
    const singleVariant = uniqueVariants[0];
    const price =
      singleVariant !== undefined ? singleVariant.price : product.price;
    const availability = resolveAvailability({
      inventoryQty:
        singleVariant !== undefined
          ? singleVariant.inventoryQty
          : product.inventoryQty,
      inStock:
        singleVariant !== undefined ? singleVariant.inStock : product.inStock,
      inventoryTracked:
        options.inventoryTracked !== undefined
          ? options.inventoryTracked
          : singleVariant?.inventoryTracked,
      inventoryPolicy: singleVariant?.inventoryPolicy,
    });
    const offer = buildOffer({
      price,
      currency,
      productUrl: canonicalUrl,
      availability,
      sellerName: orgName || undefined,
      shippingPolicyApproved: Boolean(shippingPolicy),
      returnPolicyApproved: Boolean(returnPolicy),
      settings,
      organizationId,
      returnPolicyId,
    });

    const productNode: Record<string, unknown> = {
      "@type": "Product",
      "@id": canonicalUrl ? `${canonicalUrl}#product` : `#product-${product.id}`,
      name: titleCheck.value || product.title,
    };
    if (canonicalUrl) productNode.url = canonicalUrl;
    if (descCheck.value) productNode.description = descCheck.value;
    if (validImages.length > 0) productNode.image = validImages;
    if (product.sku) productNode.sku = product.sku;
    if (canPublishFact(k?.gtin, product)) {
      productNode.gtin = k!.gtin.value;
    }
    if (verifiedBrand) {
      productNode.brand = { "@type": "Brand", name: verifiedBrand };
    }
    if (product.category && product.category !== "Uncategorized") {
      productNode.category = product.category;
    }
    if (additionalProperty.length > 0) {
      productNode.additionalProperty = additionalProperty;
    }
    if (offer) productNode.offers = offer;

    graph.push(productNode);
  }

  // FAQPage: ONLY when approved for distribution, FAQs verified, AND confirmed visible
  if (canPublishFaq(product, options)) {
    graph.push({
      "@type": "FAQPage",
      "@id": canonicalUrl ? `${canonicalUrl}#faq` : `#faq-${product.id}`,
      mainEntity: product.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answer,
        },
      })),
    });
  }

  const jsonLd = JSON.stringify(
    {
      "@context": "https://schema.org",
      "@graph": graph,
    },
    null,
    2
  );

  const validation = validateProductJsonLd(jsonLd, product);

  return {
    jsonLd,
    schemaTypes: validation.schemaTypes,
    validation,
    generatedAt,
    lastSyncAt: settings.lastShopifySync,
    approvedForDistribution,
  };
}
