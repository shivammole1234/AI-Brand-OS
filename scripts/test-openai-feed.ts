import assert from "assert/strict";
import { buildOpenAiDiscoveryFeed } from "../lib/feeds/openai-discovery";
import {
  buildDefaultBrandProfile,
  buildDefaultPolicies,
  buildProductKnowledgeFromRecord,
} from "../lib/knowledge";
import { BrandProfile, BrandSettings, ProductRecord } from "../lib/types";

const now = "2026-12-13T00:00:00.000Z";

function makeSettings(overrides: Partial<BrandSettings> = {}): BrandSettings {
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
    ...overrides,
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

// 1. Stable schema required fields present
{
  const p = makeProduct();
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]));
  const rec = JSON.parse(res.content);
  for (const field of ["item_id", "title", "description", "url", "brand", "seller_name", "image_url", "availability", "price", "target_countries", "store_country"]) {
    assert.ok(field in rec, `Missing required field ${field}`);
  }
  passed.push("1. Stable schema required fields are enforced");
}

// 2. Approved product included
{
  const p = makeProduct();
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]));
  assert.equal(res.summary.exportableRecords, 1);
  passed.push("2. Approved product is included");
}

// 3. Unapproved product excluded
{
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = false;
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]));
  assert.equal(res.summary.exportableRecords, 0);
  assert.equal(res.summary.excludedUnapprovedRecords, 1);
  passed.push("3. Unapproved product is excluded");
}

// 4. Variants produce separate JSONL records
{
  const p = makeProduct({
    variants: [
      { id: "gid://shopify/ProductVariant/1", title: "30ml", sku: "V-30", price: 799, inventoryQty: 5, inStock: true, inventoryTracked: true, inventoryPolicy: "DENY" },
      { id: "gid://shopify/ProductVariant/2", title: "50ml", sku: "V-50", price: 1199, inventoryQty: 3, inStock: true, inventoryTracked: true, inventoryPolicy: "DENY" },
    ],
  });
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]));
  const lines = res.content.split("\n").filter(Boolean);
  assert.equal(lines.length, 2);
  passed.push("4. Variants produce separate JSONL records");
}

// 5. Variant grouping accurate
{
  const p = makeProduct({
    variants: [
      { id: "gid://shopify/ProductVariant/1", title: "30ml", sku: "V-30", price: 799, inventoryQty: 5, inStock: true, inventoryTracked: true, inventoryPolicy: "DENY" },
      { id: "gid://shopify/ProductVariant/2", title: "50ml", sku: "V-50", price: 1199, inventoryQty: 3, inStock: true, inventoryTracked: true, inventoryPolicy: "DENY" },
    ],
  });
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]));
  const r1 = JSON.parse(res.content.split("\n")[0]);
  assert.equal(r1.group_id, "1");
  assert.equal(r1.listing_has_variations, true);
  passed.push("5. Variant group_id and listing_has_variations accurate");
}

// 6. Unknown optional fields omitted
{
  const p = makeProduct();
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]));
  const rec = JSON.parse(res.content);
  assert.ok(!("gtin" in rec));
  assert.ok(!("review_count" in rec));
  assert.ok(!("star_rating" in rec));
  passed.push("6. Unknown optional fields omitted cleanly");
}

// 7. Availability mapping accurate (untracked -> unknown)
{
  const p = makeProduct({
    variants: [
      { id: "v1", title: "Untracked", sku: "U-1", price: 799, inventoryQty: null, inStock: null, inventoryTracked: false, inventoryPolicy: "DENY" },
    ],
  });
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]));
  const rec = JSON.parse(res.content);
  assert.equal(rec.availability, "unknown");
  passed.push("7. Untracked inventory maps to explicit unknown");
}

// 8. Price formatting valid
{
  const p = makeProduct({ price: 799 });
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]));
  const rec = JSON.parse(res.content);
  assert.equal(rec.price, "799.00 INR");
  passed.push("8. ISO currency price formatting valid");
}

// 9. Missing seller_name blocks export
{
  const noSellerSettings = makeSettings({ brandName: "" });
  const p = makeProduct();
  const profile = makeProfile(noSellerSettings, [p]);
  profile.officialName = "";
  const res = buildOpenAiDiscoveryFeed([p], noSellerSettings, profile);
  assert.equal(res.summary.exportableRecords, 0);
  assert.ok(res.summary.issues.some((i) => i.code === "MISSING_SELLER_NAME"));
  passed.push("9. Missing seller_name validated and blocks export");
}

// 10. India target country triggers market eligibility warning
{
  const p = makeProduct();
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]), {
    storeCountry: "IN",
    targetCountries: ["IN"],
  });
  assert.ok(res.marketEligibilityWarning);
  assert.equal(res.summary.valid, false);
  passed.push("10. Target country IN triggers explicit market eligibility warning");
}

// 11. JSONL serialization valid
{
  const p = makeProduct();
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]));
  for (const line of res.content.split("\n").filter(Boolean)) {
    assert.doesNotThrow(() => JSON.parse(line));
  }
  passed.push("11. JSONL serialization parses cleanly line-by-line");
}

// 12. Ads and checkout fields never emitted
{
  const p = makeProduct();
  const res = buildOpenAiDiscoveryFeed([p], settings, makeProfile(settings, [p]));
  const rec = JSON.parse(res.content);
  assert.ok(!("enable_checkout" in rec));
  assert.ok(!("enable_ads" in rec));
  passed.push("12. Ads and checkout fields are never enabled");
}

console.log("\n=== OPENAI PRODUCT DISCOVERY FEED TEST RESULTS ===");
for (const line of passed) console.log("PASS:", line);
console.log(`Total: ${passed.length}/12 passed`);
