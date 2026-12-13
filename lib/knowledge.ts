import {
  BrandPolicies,
  BrandProfile,
  BrandSettings,
  CompletenessCheck,
  KnowledgeFact,
  KnowledgeSourceType,
  KnowledgeStatus,
  KnowledgeSummary,
  ProductCompletenessReport,
  ProductKnowledgeProfile,
  ProductRecord,
  StoreSchema,
} from "./types";

function makeFact<T>(
  value: T,
  source: string,
  sourceType: KnowledgeSourceType,
  status: KnowledgeStatus,
  updatedAt: string
): KnowledgeFact<T> {
  return { value, source, sourceType, status, updatedAt };
}

function isNonEmptyString(val: unknown): boolean {
  return typeof val === "string" && val.trim().length > 0;
}

function isNonEmptyArray(val: unknown): boolean {
  return Array.isArray(val) && val.length > 0;
}

export function buildDefaultBrandProfile(
  settings: BrandSettings,
  products: ProductRecord[]
): BrandProfile {
  const baseUrl = (settings.storefrontUrl || `https://${settings.shopifyDomain || ""}`).replace(/\/$/, "");
  const categories = Array.from(
    new Set(
      products
        .map((p) => p.category)
        .filter((c) => Boolean(c && c !== "Uncategorized"))
    )
  ).slice(0, 12);

  const hasSkincare = products.some(
    (p) =>
      p.title.toLowerCase().includes("skin care") ||
      (p.vendor || p.keySpecs?.Vendor || "").toLowerCase().includes("skin care")
  );

  return {
    officialName: hasSkincare ? "My Own Skin Care" : settings.brandName || "My Brand",
    description: settings.tagline || "",
    websiteUrl: baseUrl,
    logoUrl: "",
    industry: hasSkincare ? "Skincare & Beauty (D2C)" : "D2C Ecommerce",
    productCategories: categories,
    contactEmail: settings.supportEmail || "",
    contactPhone: "",
    supportUrl: baseUrl ? `${baseUrl}/pages/contact` : "",
    socialLinks: {
      instagram: "",
      facebook: "",
      youtube: "",
      twitter: "",
      linkedin: "",
    },
    shippingPolicyUrl: baseUrl ? `${baseUrl}/policies/shipping-policy` : "",
    returnPolicyUrl: baseUrl ? `${baseUrl}/policies/refund-policy` : "",
    updatedAt: settings.lastShopifySync || new Date().toISOString(),
  };
}

export function buildDefaultPolicies(
  settings: BrandSettings,
  brandProfile: BrandProfile
): BrandPolicies {
  const now = new Date().toISOString();
  return {
    shipping: {
      value: brandProfile.shippingPolicyUrl
        ? `Free shipping above ₹${settings.freeShippingThreshold}. Policy: ${brandProfile.shippingPolicyUrl}`
        : "",
      approved: false,
      updatedAt: now,
    },
    deliveryEstimates: {
      value: "",
      approved: false,
      updatedAt: now,
    },
    cod: {
      value: settings.codAvailable
        ? "Cash on Delivery (COD) available across India."
        : "Prepaid orders only.",
      approved: false,
      updatedAt: now,
    },
    returns: {
      value: brandProfile.returnPolicyUrl
        ? `${settings.returnWindowDays}-day return window. Policy: ${brandProfile.returnPolicyUrl}`
        : "",
      approved: false,
      updatedAt: now,
    },
    refunds: {
      value: "",
      approved: false,
      updatedAt: now,
    },
    exchanges: {
      value: "",
      approved: false,
      updatedAt: now,
    },
    cancellation: {
      value: "",
      approved: false,
      updatedAt: now,
    },
    contact: {
      value: brandProfile.contactEmail || settings.supportEmail || "",
      approved: false,
      updatedAt: now,
    },
  };
}

export function ensureBrandProfile(store: StoreSchema): BrandProfile {
  if (!store.brandProfile) {
    store.brandProfile = buildDefaultBrandProfile(store.settings, store.products);
  } else {
    // Keep categories fresh when empty
    if (
      store.brandProfile.productCategories.length === 0 &&
      store.products.length > 0
    ) {
      store.brandProfile.productCategories = Array.from(
        new Set(
          store.products
            .map((p) => p.category)
            .filter((c) => Boolean(c && c !== "Uncategorized"))
        )
      ).slice(0, 12);
    }
  }
  if (!store.brandProfile.policies) {
    store.brandProfile.policies = buildDefaultPolicies(
      store.settings,
      store.brandProfile
    );
  }
  return store.brandProfile;
}

export function buildProductKnowledgeFromRecord(
  product: ProductRecord,
  brandProfile: BrandProfile,
  settings: BrandSettings
): ProductKnowledgeProfile {
  const existing = product.knowledge;
  const now = product.lastAuditedAt || new Date().toISOString();
  const baseUrl = (settings.storefrontUrl || `https://${settings.shopifyDomain || ""}`).replace(/\/$/, "");
  const canonicalUrl =
    product.canonicalUrl || (baseUrl && product.handle ? `${baseUrl}/products/${product.handle}` : "");
  const vendor = product.vendor || product.keySpecs?.Vendor || brandProfile.officialName;
  const images = product.imageUrl ? [product.imageUrl] : [];
  const gtin = product.gtin || product.variants?.find((v) => v.barcode)?.barcode || "";

  const keepMerchantFact = <T,>(
    existingFact: KnowledgeFact<T> | undefined,
    fallbackFact: KnowledgeFact<T>
  ): KnowledgeFact<T> => {
    if (existingFact && existingFact.sourceType === "merchant_input") {
      return existingFact;
    }
    if (existingFact && existingFact.status === "verified" && existingFact.sourceType !== "ai_generated") {
      return existingFact;
    }
    return fallbackFact;
  };

  return {
    productId: product.id,
    identity: makeFact(
      product.shopifyId || product.id,
      "Shopify Admin GraphQL",
      "shopify_sync",
      product.shopifyId ? "verified" : "pending",
      now
    ),
    brand: keepMerchantFact(
      existing?.brand,
      makeFact(
        vendor,
        "Shopify Product Vendor",
        "shopify_sync",
        isNonEmptyString(vendor) ? "verified" : "unknown",
        now
      )
    ),
    title: makeFact(
      product.title,
      "Shopify Admin GraphQL",
      "shopify_sync",
      isNonEmptyString(product.title) ? "verified" : "unknown",
      now
    ),
    description: keepMerchantFact(
      existing?.description,
      makeFact(
        product.description,
        "Shopify Admin GraphQL",
        "shopify_sync",
        isNonEmptyString(product.description) ? "verified" : "unknown",
        now
      )
    ),
    canonicalUrl: keepMerchantFact(
      existing?.canonicalUrl,
      makeFact(
        canonicalUrl,
        "Shopify Product Handle",
        "system_derived",
        isNonEmptyString(canonicalUrl) ? "verified" : "unknown",
        now
      )
    ),
    images: makeFact(
      images,
      "Shopify CDN",
      "shopify_sync",
      images.length > 0 ? "verified" : "unknown",
      now
    ),
    sku: makeFact(
      product.sku || "",
      "Shopify Variant SKU",
      "shopify_sync",
      isNonEmptyString(product.sku) ? "verified" : "unknown",
      now
    ),
    gtin: keepMerchantFact(
      existing?.gtin,
      makeFact(
        gtin,
        gtin ? "Shopify Variant Barcode" : "Not provided",
        gtin ? "shopify_sync" : "system_derived",
        gtin ? "verified" : "unknown",
        now
      )
    ),
    price: makeFact(
      product.price,
      "Shopify Variant Price",
      "shopify_sync",
      product.price > 0 ? "verified" : "pending",
      now
    ),
    currency: makeFact(
      settings.currency || "INR",
      "Shopify Store Settings",
      "shopify_sync",
      "verified",
      now
    ),
    inventoryStatus: makeFact(
      product.inStock ? `InStock (${product.inventoryQty})` : "OutOfStock",
      "Shopify Inventory",
      "shopify_sync",
      "verified",
      now
    ),
    ingredients: keepMerchantFact(
      existing?.ingredients,
      makeFact(
        product.ingredients || [],
        product.ingredients?.length ? "Shopify Product Tags (review required)" : "Not provided",
        product.ingredients?.length ? "shopify_sync" : "system_derived",
        product.ingredients?.length ? "pending" : "unknown",
        now
      )
    ),
    specifications: keepMerchantFact(
      existing?.specifications,
      makeFact(
        product.keySpecs || {},
        "Shopify Product Metadata",
        "shopify_sync",
        Object.keys(product.keySpecs || {}).length > 0 ? "verified" : "unknown",
        now
      )
    ),
    benefits: keepMerchantFact(
      existing?.benefits,
      makeFact([], "Not provided", "merchant_input", "unknown", now)
    ),
    intendedUsage: keepMerchantFact(
      existing?.intendedUsage,
      makeFact("", "Not provided", "merchant_input", "unknown", now)
    ),
    usageInstructions: keepMerchantFact(
      existing?.usageInstructions,
      makeFact("", "Not provided", "merchant_input", "unknown", now)
    ),
    certifications: keepMerchantFact(
      existing?.certifications,
      makeFact([], "Not provided", "merchant_input", "unknown", now)
    ),
    // AI-generated FAQs are NEVER auto-verified
    faqVerification:
      existing?.faqVerification && existing.faqVerification !== "unknown"
        ? existing.faqVerification
        : product.faqs && product.faqs.length > 0
        ? "pending"
        : "unknown",
    shippingInfo: keepMerchantFact(
      existing?.shippingInfo,
      makeFact(
        brandProfile.shippingPolicyUrl
          ? `Free shipping above ₹${settings.freeShippingThreshold}; Policy: ${brandProfile.shippingPolicyUrl}`
          : "",
        brandProfile.shippingPolicyUrl ? "Brand Profile" : "Not provided",
        "system_derived",
        brandProfile.shippingPolicyUrl ? "pending" : "unknown",
        now
      )
    ),
    returnInfo: keepMerchantFact(
      existing?.returnInfo,
      makeFact(
        brandProfile.returnPolicyUrl
          ? `${settings.returnWindowDays}-day return window; Policy: ${brandProfile.returnPolicyUrl}`
          : "",
        brandProfile.returnPolicyUrl ? "Brand Profile" : "Not provided",
        "system_derived",
        brandProfile.returnPolicyUrl ? "pending" : "unknown",
        now
      )
    ),
    evidenceNote: keepMerchantFact(
      existing?.evidenceNote,
      makeFact("", "Not provided", "merchant_input", "unknown", now)
    ),
    claims: existing?.claims || [],
    aiSuggestions: existing?.aiSuggestions,
    approvedForDistribution: existing?.approvedForDistribution ?? false,
    approvedAt: existing?.approvedAt ?? null,
    updatedAt: existing?.updatedAt || now,
  };
}

export function evaluateProductCompleteness(
  product: ProductRecord,
  brandProfile: BrandProfile,
  settings: BrandSettings
): ProductCompletenessReport {
  const k =
    product.knowledge ||
    buildProductKnowledgeFromRecord(product, brandProfile, settings);

  // Only award points for non-empty, non-unknown, non-rejected facts
  const earnsPoints = (fact: KnowledgeFact<unknown>, present: boolean) =>
    present && fact.status !== "unknown" && fact.status !== "rejected";

  const rawChecks: Array<{
    key: string;
    label: string;
    weight: number;
    present: boolean;
    status: KnowledgeStatus;
    recommendation: string;
  }> = [
    {
      key: "identity",
      label: "Product Identity (ID / SKU / Brand)",
      weight: 10,
      present:
        earnsPoints(k.identity, isNonEmptyString(k.identity.value)) &&
        earnsPoints(k.brand, isNonEmptyString(k.brand.value)) &&
        earnsPoints(k.sku, isNonEmptyString(k.sku.value)),
      status: k.identity.status,
      recommendation: "Verify Shopify ID, SKU, and official brand name.",
    },
    {
      key: "description",
      label: "Product Description",
      weight: 10,
      present: earnsPoints(
        k.description,
        isNonEmptyString(k.description.value) && k.description.value.trim().length >= 40
      ),
      status: k.description.status,
      recommendation: "Add a clear, factual description (40+ chars) with key attributes.",
    },
    {
      key: "images",
      label: "Product Images",
      weight: 8,
      present: earnsPoints(k.images, isNonEmptyArray(k.images.value)),
      status: k.images.status,
      recommendation: "Add at least one verified high-resolution product image on Shopify.",
    },
    {
      key: "price",
      label: "Price & Currency",
      weight: 10,
      present: earnsPoints(k.price, typeof k.price.value === "number" && k.price.value > 0),
      status: k.price.status,
      recommendation: "Confirm active selling price (> 0) and currency.",
    },
    {
      key: "availability",
      label: "Inventory / Availability",
      weight: 6,
      present: earnsPoints(k.inventoryStatus, isNonEmptyString(k.inventoryStatus.value)),
      status: k.inventoryStatus.status,
      recommendation: "Ensure inventory tracking is enabled and synced from Shopify.",
    },
    {
      key: "attributes",
      label: "Product Attributes & GTIN",
      weight: 8,
      present:
        earnsPoints(k.gtin, isNonEmptyString(k.gtin.value)) ||
        earnsPoints(k.canonicalUrl, isNonEmptyString(k.canonicalUrl.value)),
      status: isNonEmptyString(k.gtin.value) ? k.gtin.status : "pending",
      recommendation: "Add variant GTIN/EAN barcode in Shopify for richer AI shopping verification.",
    },
    {
      key: "ingredients_specs",
      label: "Ingredients / Specifications",
      weight: 10,
      present:
        earnsPoints(k.ingredients, isNonEmptyArray(k.ingredients.value)) &&
        k.ingredients.status === "verified",
      status: k.ingredients.status,
      recommendation: "Replace raw Shopify tags with verified ingredients & specifications.",
    },
    {
      key: "benefits_usage",
      label: "Benefits & Usage Instructions",
      weight: 10,
      present:
        earnsPoints(k.benefits, isNonEmptyArray(k.benefits.value)) ||
        earnsPoints(k.usageInstructions, isNonEmptyString(k.usageInstructions.value)),
      status: isNonEmptyArray(k.benefits.value)
        ? k.benefits.status
        : k.usageInstructions.status,
      recommendation: "Add verified benefits, intended usage, and step-by-step instructions.",
    },
    {
      key: "shipping",
      label: "Shipping Policy Information",
      weight: 7,
      present: earnsPoints(k.shippingInfo, isNonEmptyString(k.shippingInfo.value)),
      status: k.shippingInfo.status,
      recommendation: "Link a verified shipping policy URL in Brand Profile.",
    },
    {
      key: "returns",
      label: "Return Policy Information",
      weight: 7,
      present: earnsPoints(k.returnInfo, isNonEmptyString(k.returnInfo.value)),
      status: k.returnInfo.status,
      recommendation: "Link a verified return policy URL and window in Brand Profile.",
    },
    {
      key: "faqs",
      label: "Product FAQs (Verified)",
      weight: 8,
      present:
        Array.isArray(product.faqs) &&
        product.faqs.length > 0 &&
        k.faqVerification === "verified",
      status: k.faqVerification,
      recommendation:
        product.faqs?.length > 0
          ? "Review and verify AI-generated FAQs — unverified FAQs earn 0 completeness points."
          : "Generate or author factual product FAQs and verify them.",
    },
    {
      key: "evidence",
      label: "Supporting Evidence / Certifications",
      weight: 6,
      present:
        earnsPoints(k.certifications, isNonEmptyArray(k.certifications.value)) ||
        earnsPoints(k.evidenceNote, isNonEmptyString(k.evidenceNote.value)),
      status: isNonEmptyArray(k.certifications.value)
        ? k.certifications.status
        : k.evidenceNote.status,
      recommendation: "Add certifications (e.g., Dermatologically Tested, Cruelty-Free) or lab/evidence notes.",
    },
  ];

  const checks: CompletenessCheck[] = rawChecks.map((c) => ({
    key: c.key,
    label: c.label,
    weight: c.weight,
    score: c.present ? c.weight : 0,
    present: c.present,
    status: c.status,
    recommendation: c.present ? undefined : c.recommendation,
  }));

  const totalWeight = checks.reduce((sum, c) => sum + c.weight, 0);
  const earned = checks.reduce((sum, c) => sum + c.score, 0);
  const score = totalWeight > 0 ? Math.round((earned / totalWeight) * 100) : 0;

  const factList: KnowledgeFact<unknown>[] = [
    k.identity,
    k.brand,
    k.title,
    k.description,
    k.canonicalUrl,
    k.images,
    k.sku,
    k.gtin,
    k.price,
    k.currency,
    k.inventoryStatus,
    k.ingredients,
    k.specifications,
    k.benefits,
    k.intendedUsage,
    k.usageInstructions,
    k.certifications,
    k.shippingInfo,
    k.returnInfo,
    k.evidenceNote,
  ];

  const verifiedFactsCount =
    factList.filter((f) => f.status === "verified").length +
    (k.faqVerification === "verified" ? 1 : 0);
  const pendingFactsCount =
    factList.filter((f) => f.status === "pending").length +
    (k.faqVerification === "pending" ? 1 : 0);

  return {
    score,
    isComplete: score >= 80,
    verifiedFactsCount,
    pendingFactsCount,
    missingFields: checks.filter((c) => !c.present).map((c) => c.label),
    recommendations: checks
      .filter((c) => !c.present && c.recommendation)
      .map((c) => c.recommendation!),
    checks,
  };
}

export function computeKnowledgeSummary(store: StoreSchema): KnowledgeSummary {
  const brandProfile = ensureBrandProfile(store);
  let completeProducts = 0;
  let totalScore = 0;
  let verifiedFacts = 0;
  let pendingClaims = 0;
  let missingInfoCount = 0;

  for (const product of store.products) {
    const report = evaluateProductCompleteness(product, brandProfile, store.settings);
    totalScore += report.score;
    if (report.isComplete) completeProducts++;
    verifiedFacts += report.verifiedFactsCount;
    pendingClaims += report.pendingFactsCount;
    missingInfoCount += report.missingFields.length;
  }

  const totalProducts = store.products.length;
  return {
    totalProducts,
    completeProducts,
    incompleteProducts: totalProducts - completeProducts,
    averageCompleteness: totalProducts > 0 ? Math.round(totalScore / totalProducts) : 0,
    verifiedFacts,
    pendingClaims,
    missingInfoCount,
    lastSyncAt: store.settings.lastShopifySync,
  };
}
