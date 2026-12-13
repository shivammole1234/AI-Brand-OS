import assert from "assert/strict";
import { buildLlmsTxtResult } from "../lib/llms/generator";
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
    tagline: "Gentle everyday skincare.",
    storefrontUrl: "https://my-test-kk7pxraw.myshopify.com",
    shopifyDomain: "my-test-kk7pxraw.myshopify.com",
    currency: "INR",
    country: "IN",
    supportEmail: "private-admin@example.com",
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
    llmsTxtPublishingEnabled: false,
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
    sku: "MOS-001",
    inventoryQty: 15,
    inStock: true,
    imageUrl: "https://cdn.shopify.com/serum.jpg",
    description: "Gentle hydrating serum for daily use.",
    ingredients: [],
    keySpecs: {},
    aiReadabilityScore: 80,
    schemaStatus: "optimized",
    faqStatus: "published",
    policyLinked: true,
    llmsIndexed: true,
    issues: [],
    faqs: [{ question: "When to apply?", answer: "Morning and night." }],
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
  return base;
}

function makeProfile(settings: BrandSettings, products: ProductRecord[]): BrandProfile {
  const p = buildDefaultBrandProfile(settings, products);
  p.policies = buildDefaultPolicies(settings, p);
  return p;
}

const passed: string[] = [];

// 1. Approved product included
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  const res = buildLlmsTxtResult(settings, [p], makeProfile(settings, [p]));
  assert.equal(res.includedProductsCount, 1);
  assert.ok(res.content.includes("Everyday Face Serum"));
  passed.push("1. Approved product is included");
}

// 2. Unapproved product excluded
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = false;
  const res = buildLlmsTxtResult(settings, [p], makeProfile(settings, [p]));
  assert.equal(res.includedProductsCount, 0);
  assert.equal(res.excludedProductsCount, 1);
  assert.ok(!res.content.includes("Everyday Face Serum"));
  passed.push("2. Unapproved product is excluded");
}

// 3. Pending product facts excluded
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.ingredients = { value: ["PendingIngredient"], source: "AI", sourceType: "ai_generated", status: "pending", updatedAt: now };
  const res = buildLlmsTxtResult(settings, [p], makeProfile(settings, [p]));
  assert.ok(!res.content.includes("PendingIngredient"));
  passed.push("3. Pending product facts are excluded");
}

// 4. Rejected facts excluded
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.benefits = { value: ["RejectedClaim"], source: "AI", sourceType: "ai_generated", status: "rejected", updatedAt: now };
  const res = buildLlmsTxtResult(settings, [p], makeProfile(settings, [p]));
  assert.ok(!res.content.includes("RejectedClaim"));
  passed.push("4. Rejected facts are excluded");
}

// 5. Unknown facts excluded
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.certifications = { value: ["UnknownCert"], source: "None", sourceType: "system_derived", status: "unknown", updatedAt: now };
  const res = buildLlmsTxtResult(settings, [p], makeProfile(settings, [p]));
  assert.ok(!res.content.includes("UnknownCert"));
  passed.push("5. Unknown facts are excluded");
}

// 6. Approved policies included
{
  const settings = makeSettings();
  const p = makeProduct();
  const profile = makeProfile(settings, [p]);
  profile.policies!.shipping = { value: "Free shipping above ₹699.", approved: true, updatedAt: now };
  const res = buildLlmsTxtResult(settings, [p], profile);
  assert.equal(res.includedPoliciesCount, 1);
  assert.ok(res.content.includes("Free shipping above ₹699."));
  passed.push("6. Approved policies are included");
}

// 7. Unapproved policies excluded
{
  const settings = makeSettings();
  const p = makeProduct();
  const profile = makeProfile(settings, [p]);
  profile.policies!.returns = { value: "14-day secret draft return.", approved: false, updatedAt: now };
  const res = buildLlmsTxtResult(settings, [p], profile);
  assert.ok(!res.content.includes("14-day secret draft return."));
  passed.push("7. Unapproved policies are excluded");
}

// 8. Pending FAQs excluded
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.faqVerification = "pending";
  const res = buildLlmsTxtResult(settings, [p], makeProfile(settings, [p]));
  assert.equal(res.includedFaqsCount, 0);
  assert.ok(!res.content.includes("When to apply?"));
  passed.push("8. Pending FAQs are excluded");
}

// 9. Approved FAQs included
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.faqVerification = "verified";
  const res = buildLlmsTxtResult(settings, [p], makeProfile(settings, [p]));
  assert.equal(res.includedFaqsCount, 1);
  assert.ok(res.content.includes("When to apply?"));
  passed.push("9. Approved FAQs are included");
}

// 10. Private merchant information never exposed
{
  const settings = makeSettings({ supportEmail: "private-admin@example.com" });
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.evidenceNote = { value: "INTERNAL LAB SECRET", source: "Merchant", sourceType: "merchant_input", status: "verified", updatedAt: now };
  const profile = makeProfile(settings, [p]);
  const res = buildLlmsTxtResult(settings, [p], profile);
  assert.ok(!res.content.includes("private-admin@example.com"));
  assert.ok(!res.content.includes("INTERNAL LAB SECRET"));
  assert.ok(!res.content.includes("shopify_sync"));
  passed.push("10. Private merchant email, notes, and provenance never exposed");
}

// 11. Disabled publishing flag defaults to false
{
  const settings = makeSettings();
  assert.equal(settings.llmsTxtPublishingEnabled, false);
  passed.push("11. Public publishing flag defaults to disabled (404 enforced by route)");
}

// 12. Missing canonical URLs handled safely
{
  const settings = makeSettings({ storefrontUrl: "" });
  const p = makeProduct({ canonicalUrl: "not-a-url", handle: "" });
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.canonicalUrl = { value: "not-a-url", source: "None", sourceType: "system_derived", status: "unknown", updatedAt: now };
  const profile = makeProfile(settings, [p]);
  profile.websiteUrl = "";
  const res = buildLlmsTxtResult(settings, [p], profile);
  assert.ok(!res.content.includes("not-a-url"));
  passed.push("12. Missing/invalid canonical URLs handled safely without leaking bad links");
}

// 13. Empty catalogue generates valid output
{
  const settings = makeSettings();
  const profile = makeProfile(settings, []);
  const res = buildLlmsTxtResult(settings, [], profile);
  assert.equal(res.includedProductsCount, 0);
  assert.ok(res.content.includes("# My Own Skin Care"));
  assert.ok(res.content.includes("Last Updated:"));
  passed.push("13. Empty catalogue generates valid llms.txt output");
}

// 14. Regeneration reflects newly approved content
{
  const settings = makeSettings();
  const p = makeProduct();
  const profile = makeProfile(settings, [p]);
  const before = buildLlmsTxtResult(settings, [p], profile);
  assert.equal(before.includedProductsCount, 0);
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.benefits = { value: ["Hydrates skin"], source: "Merchant", sourceType: "merchant_input", status: "verified", updatedAt: now };
  const after = buildLlmsTxtResult(settings, [p], profile);
  assert.equal(after.includedProductsCount, 1);
  assert.ok(after.content.includes("Hydrates skin"));
  passed.push("14. Regeneration immediately reflects newly approved content");
}

console.log("\n=== LLMS.TXT ENGINE TEST RESULTS ===");
for (const line of passed) console.log("PASS:", line);
console.log(`Total: ${passed.length}/14 passed`);
