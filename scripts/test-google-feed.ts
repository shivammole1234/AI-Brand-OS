import assert from "assert/strict";
import { buildGoogleMerchantFeed } from "../lib/feeds/google-merchant";
import {
  buildDefaultBrandProfile,
  buildDefaultPolicies,
  buildProductKnowledgeFromRecord,
} from "../lib/knowledge";
import { BrandProfile, BrandSettings, ProductRecord } from "../lib/types";

const now = "2026-12-13T00:00:00.000Z";

function makeSettings(): BrandSettings {
  return {
    brandName: "My Own Skin Care",
    tagline: "Gentle skincare.",
    storefrontUrl: "https://my-test-kk7pxraw.myshopify.com",
    shopifyDomain: "my-test-kk7pxraw.myshopify.com",
    currency: "INR",
    country: "IN",
    supportEmail: "care@example.com",
    returnWindowDays: 14,
    freeShippingThreshold: 699,
    codAvailable: true,
    lastShopifySync: now,
    shopifyConnected: true,
    geminiConfigured: true,
    competitors: [],
    aiCrawlersAllowed: {
      "OAI-SearchBot": true,
      "Google-Extended": true,
      "PerplexityBot": true,
      "ClaudeBot": true,
      "GPTBot": false,
    },
  };
}

function makeProduct(overrides: Partial<ProductRecord> = {}): ProductRecord {
  const settings = makeSettings();
  const base: ProductRecord = {
    id: "prod_1",
    shopifyId: "gid://shopify/Product/1",
    handle: "everyday-face-serum",
    title: "Everyday Face Serum",
    category: "Serums",
    price: 799,
    sku: "MOS-SER-01",
    inventoryQty: 20,
    inStock: true,
    imageUrl: "https://cdn.shopify.com/serum.jpg",
    description: "Lightweight hydrating serum for everyday skincare.",
    ingredients: [],
    keySpecs: {},
    aiReadabilityScore: 80,
    schemaStatus: "optimized",
    faqStatus: "published",
    policyLinked: true,
    llmsIndexed: true,
    issues: [],
    faqs: [],
    generatedJsonLd: null,
    shopifyPushStatus: "idle",
    lastPushedAt: null,
    lastAuditedAt: now,
    aiCitationsCount: 0,
    hallucinationRisk: "low",
    vendor: "My Own Skin Care",
    canonicalUrl: "https://my-test-kk7pxraw.myshopify.com/products/everyday-face-serum",
    ...overrides,
  };
  const profile = buildDefaultBrandProfile(settings, [base]);
  profile.policies = buildDefaultPolicies(settings, profile);
  base.knowledge =
    overrides.knowledge || buildProductKnowledgeFromRecord(base, profile, settings);
  base.knowledge.approvedForDistribution = true;
  return base;
}

function makeProfile(settings: BrandSettings, products: ProductRecord[]): BrandProfile {
  const p = buildDefaultBrandProfile(settings, products);
  p.policies = buildDefaultPolicies(settings, p);
  return p;
}

const passed: string[] = [];
const settings = makeSettings();

// 1. Approved product included
{
  const p = makeProduct();
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]));
  assert.equal(res.summary.exportableRecords, 1);
  assert.ok(res.content.includes("MOS-SER-01"));
  passed.push("1. Approved product included");
}

// 2. Unapproved product excluded
{
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = false;
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]));
  assert.equal(res.summary.exportableRecords, 0);
  assert.equal(res.summary.excludedUnapprovedRecords, 1);
  passed.push("2. Unapproved product excluded");
}

// 3. Pending facts excluded (pending description blocks export)
{
  const p = makeProduct();
  p.knowledge!.description = { value: "Pending AI desc", source: "AI", sourceType: "ai_generated", status: "pending", updatedAt: now };
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]));
  assert.equal(res.summary.exportableRecords, 0);
  assert.equal(res.summary.blockedRecords, 1);
  passed.push("3. Pending description fact excluded and blocks incomplete record");
}

// 4. Rejected facts excluded
{
  const p = makeProduct();
  p.knowledge!.description = { value: "Rejected desc", source: "AI", sourceType: "ai_generated", status: "rejected", updatedAt: now };
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]));
  assert.ok(!res.content.includes("Rejected desc"));
  passed.push("4. Rejected facts excluded");
}

// 5. Variant identifiers remain stable
{
  const p = makeProduct({
    variants: [
      { id: "gid://shopify/ProductVariant/101", title: "30ml", sku: "SER-30", price: 799, inventoryQty: 5, inStock: true, inventoryTracked: true, inventoryPolicy: "DENY" },
      { id: "gid://shopify/ProductVariant/102", title: "50ml", sku: "SER-50", price: 1199, inventoryQty: 8, inStock: true, inventoryTracked: true, inventoryPolicy: "DENY" },
    ],
  });
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]));
  assert.equal(res.summary.exportableRecords, 2);
  assert.ok(res.content.includes("SER-30") && res.content.includes("SER-50"));
  assert.ok(res.content.includes("variant=101") && res.content.includes("variant=102"));
  passed.push("5. Variant identifiers and URLs remain stable");
}

// 6. Variant prices & sale_price accurate
{
  const p = makeProduct({
    variants: [
      { id: "v1", title: "30ml", sku: "SER-30", price: 799, compareAtPrice: 999, inventoryQty: 5, inStock: true, inventoryTracked: true, inventoryPolicy: "DENY" },
    ],
  });
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]));
  assert.ok(res.content.includes("999.00 INR\t799.00 INR"));
  passed.push("6. Variant price and sale_price formatted accurately");
}

// 7. Availability mapping accurate
{
  const p = makeProduct({
    variants: [
      { id: "v1", title: "In", sku: "A", price: 100, inventoryQty: 3, inStock: true, inventoryTracked: true, inventoryPolicy: "DENY" },
      { id: "v2", title: "Out", sku: "B", price: 100, inventoryQty: 0, inStock: false, inventoryTracked: true, inventoryPolicy: "DENY" },
    ],
  });
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]));
  assert.ok(res.content.includes("in_stock") && res.content.includes("out_of_stock"));
  passed.push("7. Availability mapping (in_stock / out_of_stock) accurate");
}

// 8. Invalid GTIN flagged & blocked
{
  const p = makeProduct();
  p.knowledge!.gtin = { value: "1234567890123", source: "Merchant", sourceType: "merchant_input", status: "verified", updatedAt: now };
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]));
  assert.equal(res.summary.blockedRecords, 1);
  assert.ok(res.summary.issues.some((i) => i.code === "INVALID_GTIN"));
  passed.push("8. Invalid GTIN check digit flagged and blocked");
}

// 9. Invalid URL flagged
{
  const p = makeProduct({ canonicalUrl: "bad-url" });
  p.knowledge!.canonicalUrl = { value: "bad-url", source: "None", sourceType: "system_derived", status: "verified", updatedAt: now };
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]));
  assert.ok(res.summary.issues.some((i) => i.code === "INVALID_LINK"));
  passed.push("9. Invalid product URL flagged");
}

// 10. CSV escaping valid
{
  const p = makeProduct({ title: 'Serum, "Everyday"' });
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]), { format: "csv" });
  assert.equal(res.format, "csv");
  assert.ok(res.content.includes('"Serum, ""Everyday"""'));
  passed.push("10. CSV serialization properly escapes commas and quotes");
}

// 11. INR formatting accurate
{
  const p = makeProduct({ price: 1499 });
  const res = buildGoogleMerchantFeed([p], settings, makeProfile(settings, [p]));
  assert.ok(res.content.includes("1499.00 INR"));
  passed.push("11. INR currency formatting accurate");
}

// 12. Duplicate IDs rejected
{
  const p1 = makeProduct({ id: "p1", sku: "SAME-SKU" });
  const p2 = makeProduct({ id: "p2", sku: "SAME-SKU" });
  const res = buildGoogleMerchantFeed([p1, p2], settings, makeProfile(settings, [p1, p2]));
  assert.equal(res.summary.exportableRecords, 1);
  assert.equal(res.summary.blockedRecords, 1);
  assert.ok(res.summary.issues.some((i) => i.code === "DUPLICATE_ID"));
  passed.push("12. Duplicate Google Merchant IDs rejected");
}

console.log("\n=== GOOGLE MERCHANT FEED TEST RESULTS ===");
for (const line of passed) console.log("PASS:", line);
console.log(`Total: ${passed.length}/12 passed`);
