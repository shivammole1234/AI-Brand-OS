import assert from "assert/strict";
import { buildProductJsonLdResult } from "../lib/schema/product-jsonld";
import { buildLlmsTxtResult } from "../lib/llms/generator";
import { buildGoogleMerchantFeed } from "../lib/feeds/google-merchant";
import { buildOpenAiDiscoveryFeed } from "../lib/feeds/openai-discovery";
import { analyzeDiscoveryResponse } from "../lib/discovery/analyzer";
import {
  buildDefaultBrandProfile,
  buildDefaultPolicies,
  buildProductKnowledgeFromRecord,
} from "../lib/knowledge";
import { BrandSettings, ProductRecord } from "../lib/types";

const now = "2026-12-13T12:00:00.000Z";

const settings: BrandSettings = {
  brandName: "My Own Skin Care",
  tagline: "Gentle skincare.",
  storefrontUrl: "https://my-test-kk7pxraw.myshopify.com",
  shopifyDomain: "my-test-kk7pxraw.myshopify.com",
  currency: "INR",
  country: "IN",
  supportEmail: "private@example.com",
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

const base: ProductRecord = {
  id: "prod_e2e",
  shopifyId: "gid://shopify/Product/999",
  handle: "everyday-face-serum",
  title: "Everyday Face Serum",
  category: "Serums",
  price: 799,
  sku: "E2E-SER-1",
  inventoryQty: 10,
  inStock: true,
  imageUrl: "https://cdn.shopify.com/e2e.jpg",
  description: "Gentle hydrating serum for everyday routines.",
  ingredients: [],
  keySpecs: {},
  aiReadabilityScore: 90,
  schemaStatus: "optimized",
  faqStatus: "published",
  policyLinked: true,
  llmsIndexed: true,
  issues: [],
  faqs: [{ question: "When to use?", answer: "Daily morning and night." }],
  generatedJsonLd: null,
  shopifyPushStatus: "synced",
  lastPushedAt: now,
  lastAuditedAt: now,
  aiCitationsCount: 0,
  hallucinationRisk: "low",
  vendor: "My Own Skin Care",
  canonicalUrl: "https://my-test-kk7pxraw.myshopify.com/products/everyday-face-serum",
  variants: [
    {
      id: "gid://shopify/ProductVariant/9991",
      title: "30ml",
      sku: "E2E-SER-1",
      price: 799,
      inventoryQty: 10,
      inStock: true,
      inventoryTracked: true,
      inventoryPolicy: "DENY",
    },
  ],
};

const profile = buildDefaultBrandProfile(settings, [base]);
profile.policies = buildDefaultPolicies(settings, profile);
base.knowledge = buildProductKnowledgeFromRecord(base, profile, settings);

const passed: string[] = [];

// 1. Add pending/rejected facts + private email; verify ZERO leak across all 4 outputs when approved
base.knowledge.approvedForDistribution = true;
base.knowledge.ingredients = { value: ["PendingBotanical"], source: "AI", sourceType: "ai_generated", status: "pending", updatedAt: now };
base.knowledge.benefits = { value: ["RejectedMiracle"], source: "AI", sourceType: "ai_generated", status: "rejected", updatedAt: now };
base.knowledge.certifications = { value: ["UnknownCert"], source: "None", sourceType: "system_derived", status: "unknown", updatedAt: now };

const j1 = buildProductJsonLdResult(base, settings, profile, { faqsVisibleOnPage: true });
const l1 = buildLlmsTxtResult(settings, [base], profile);
const g1 = buildGoogleMerchantFeed([base], settings, profile);
const o1 = buildOpenAiDiscoveryFeed([base], settings, profile);

for (const [name, text] of [
  ["JSON-LD", j1.jsonLd],
  ["llms.txt", l1.content],
  ["Google Feed", g1.content],
  ["OpenAI Feed", o1.content],
] as const) {
  assert.ok(!text.includes("PendingBotanical"), `${name} leaked pending fact`);
  assert.ok(!text.includes("RejectedMiracle"), `${name} leaked rejected fact`);
  assert.ok(!text.includes("UnknownCert"), `${name} leaked unknown fact`);
  assert.ok(!text.includes("private@example.com"), `${name} leaked private email`);
}
passed.push("1. Pending/rejected/unknown facts & private email blocked across all 4 public outputs");

// 2. Price change (₹799 -> ₹899) propagates consistently across ALL modules
base.price = 899;
base.variants![0].price = 899;
base.knowledge.price.value = 899;

const j2 = buildProductJsonLdResult(base, settings, profile);
const l2 = buildLlmsTxtResult(settings, [base], profile);
const g2 = buildGoogleMerchantFeed([base], settings, profile);
const o2 = buildOpenAiDiscoveryFeed([base], settings, profile);

assert.ok(j2.jsonLd.includes("899"));
assert.ok(l2.content.includes("899"));
assert.ok(g2.content.includes("899.00 INR"));
assert.ok(o2.content.includes("899.00 INR"));

// Discovery flags old stale ₹799 price as a mismatch against updated ₹899
const d2 = analyzeDiscoveryResponse({
  rawResponse: "My Own Skin Care Everyday Face Serum costs ₹799.",
  citedUrls: [],
  brandProfile: profile,
  settings,
  products: [base],
  competitors: [],
  targetProductId: base.id,
});
assert.equal(d2.priceChecks[0].accurate, false);
assert.equal(d2.priceChecks[0].expectedPrice, 899);
assert.equal(d2.priceChecks[0].quotedPrice, 799);
passed.push("2. Price change (₹799 -> ₹899) propagates consistently & Discovery catches stale ₹799");

// 3. Removing approval immediately excludes product from llms.txt, Google & OpenAI feeds
base.knowledge.approvedForDistribution = false;
base.knowledge.ingredients.status = "verified"; // even verified restricted fact must hide!

const j3 = buildProductJsonLdResult(base, settings, profile);
const l3 = buildLlmsTxtResult(settings, [base], profile);
const g3 = buildGoogleMerchantFeed([base], settings, profile);
const o3 = buildOpenAiDiscoveryFeed([base], settings, profile);

assert.ok(!j3.jsonLd.includes("PendingBotanical")); // restricted fact withheld
assert.equal(l3.includedProductsCount, 0);
assert.equal(g3.summary.exportableRecords, 0);
assert.equal(o3.summary.exportableRecords, 0);
passed.push("3. Revoking approval immediately removes product from feeds/llms.txt & hides restricted JSON-LD facts");

console.log("\n=== CROSS-MODULE E2E CONSISTENCY TEST RESULTS ===");
for (const line of passed) console.log("PASS:", line);
console.log(`Total: ${passed.length}/3 passed`);
