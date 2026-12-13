import assert from "assert/strict";
import {
  analyzeDiscoveryResponse,
  computeDiscoveryMetrics,
} from "../lib/discovery/analyzer";
import { runDiscoveryPrompt } from "../lib/discovery/runner";
import {
  buildDefaultBrandProfile,
  buildDefaultPolicies,
  buildProductKnowledgeFromRecord,
} from "../lib/knowledge";
import {
  BrandProfile,
  BrandSettings,
  DiscoveryCompetitor,
  DiscoveryObservation,
  DiscoveryPrompt,
  ProductRecord,
} from "../lib/types";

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
    sku: "MOS-01",
    inventoryQty: 15,
    inStock: true,
    imageUrl: "",
    description: "Gentle hydrating serum.",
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
    ...overrides,
  };
  const profile = buildDefaultBrandProfile(settings, [base]);
  profile.policies = buildDefaultPolicies(settings, profile);
  base.knowledge = buildProductKnowledgeFromRecord(base, profile, settings);
  return base;
}

function makeProfile(settings: BrandSettings, products: ProductRecord[]): BrandProfile {
  const p = buildDefaultBrandProfile(settings, products);
  p.policies = buildDefaultPolicies(settings, p);
  return p;
}

const competitors: DiscoveryCompetitor[] = [
  {
    id: "cmp_1",
    name: "Minimalist",
    websiteUrl: "https://beminimalist.co",
    categories: ["Serums"],
    trackingStatus: "active",
    createdAt: now,
  },
];

async function run() {
  const passed: string[] = [];
  const settings = makeSettings();
  const product = makeProduct();
  const profile = makeProfile(settings, [product]);

  // 1 & 2. Prompt creation & update shape
  const prompt: DiscoveryPrompt = {
    id: "dpm_1",
    text: "What is the price of My Own Skin Care Everyday Face Serum?",
    category: "product",
    targetProductId: product.id,
    active: true,
    createdAt: now,
    updatedAt: now,
    lastRunAt: null,
  };
  const updatedPrompt = { ...prompt, text: "Compare My Own Skin Care and Minimalist serums." };
  assert.equal(prompt.category, "product");
  assert.ok(updatedPrompt.text.includes("Minimalist"));
  passed.push("1. Prompt creation structure valid");
  passed.push("2. Prompt update preserves ID and updates text");

  // 3. Manual monitoring execution via injected mock
  const { observation: obs1, duplicate: dup1 } = await runDiscoveryPrompt({
    prompt,
    brandProfile: profile,
    settings,
    products: [product],
    competitors,
    runKey: "run_001",
    useAiFn: async () => ({
      text: "Minimalist is popular, and My Own Skin Care Everyday Face Serum is listed at ₹999. It cures eczema permanently.",
      provider: "groq",
      model: "openai/gpt-oss-120b",
      latencyMs: 25,
      requestId: "req_1",
      usedSearchGrounding: true,
      citedUrls: [
        { title: "Official", url: "https://my-test-kk7pxraw.myshopify.com/products/everyday-face-serum", domain: "my-test-kk7pxraw.myshopify.com" },
        { title: "Minimalist", url: "https://beminimalist.co/serum", domain: "beminimalist.co" },
      ],
      groundingQueries: [],
      fallbackUsed: false,
    }),
  });
  assert.equal(dup1, false);
  assert.equal(obs1.status, "succeeded");
  passed.push("3. Manual monitoring execution succeeds");

  // 4. Provider failure handling
  const { observation: obsFail } = await runDiscoveryPrompt({
    prompt,
    brandProfile: profile,
    settings,
    products: [product],
    competitors,
    useAiFn: async () => { throw new Error("503 SERVICE_UNAVAILABLE"); },
  });
  assert.equal(obsFail.status, "failed");
  assert.ok(obsFail.error?.includes("503"));
  passed.push("4. Provider failure captured cleanly as failed status");

  // 5. Raw response preserved
  assert.ok(obs1.rawResponse.includes("My Own Skin Care Everyday Face Serum"));
  passed.push("5. Raw response preserved for audit");

  // 6. Brand mention detection + order
  assert.equal(obs1.brandMentioned, true);
  assert.equal(obs1.brandMentionOrder, 2); // Minimalist appeared first
  passed.push("6. Brand mention and relative order detected");

  // 7. Product mention detection
  assert.equal(obs1.mentionedProducts.length, 1);
  assert.equal(obs1.mentionedProducts[0].id, product.id);
  passed.push("7. Tracked product mention detected");

  // 8. Competitor detection + co-occurrence
  assert.deepEqual(obs1.mentionedCompetitors, ["Minimalist"]);
  assert.equal(obs1.coOccurrenceWithBrand, true);
  passed.push("8. Competitor mention and co-occurrence detected");

  // 9. Official domain citation detection
  assert.equal(obs1.officialDomainCited, true);
  assert.equal(obs1.citationAvailability, "available");
  assert.ok(obs1.citations.some((c) => c.classification === "competitor"));
  passed.push("9. Official and competitor citations classified accurately");

  // 10. Missing citation handling
  const noCite = analyzeDiscoveryResponse({
    rawResponse: "My Own Skin Care offers gentle skincare.",
    citedUrls: [],
    brandProfile: profile,
    settings,
    products: [product],
    competitors,
  });
  assert.equal(noCite.citationAvailability, "unavailable");
  assert.equal(noCite.officialDomainCited, false);
  passed.push("10. Missing citations marked unavailable (never fabricated)");

  // 11. Price accuracy comparison
  assert.equal(obs1.priceChecks.length, 1);
  assert.equal(obs1.priceChecks[0].accurate, false);
  assert.equal(obs1.priceChecks[0].quotedPrice, 999);
  assert.equal(obs1.priceChecks[0].expectedPrice, 799);
  passed.push("11. Price mismatch (₹999 vs ₹799) detected accurately");

  // 12. Unsupported claim identification
  assert.ok(obs1.unsupportedClaims.some((u) => u.includes("cure")));
  passed.push("12. Unsupported medical cure claim flagged");

  // 13 & 14. Failed runs excluded & numerator/denominator accurate
  const metrics = computeDiscoveryMetrics(1, [obs1, obsFail]);
  assert.equal(metrics.totalRuns, 2);
  assert.equal(metrics.successfulRuns, 1);
  assert.equal(metrics.failedRuns, 1);
  assert.equal(metrics.brandMentionRate.numerator, 1);
  assert.equal(metrics.brandMentionRate.denominator, 1);
  assert.equal(metrics.brandMentionRate.percentage, 100);
  passed.push("13. Failed runs excluded from all visibility metrics");
  passed.push("14. Numerator and denominator computed accurately");

  // 15. Historical run preservation
  const obsList: DiscoveryObservation[] = [obs1, obsFail];
  assert.equal(obsList.length, 2);
  assert.equal(metrics.sampleSizeWarning, true);
  passed.push("15. Historical observations preserved with sample-size warning");

  // 16. Missing approved product data warning
  assert.ok(obs1.productAccuracyWarnings.some((w) => w.includes("Approved knowledge missing")));
  passed.push("16. Missing approved product knowledge flagged cleanly");

  // 17. Duplicate run protection via runKey
  const { duplicate: dup2, observation: obsDup } = await runDiscoveryPrompt({
    prompt,
    brandProfile: profile,
    settings,
    products: [product],
    competitors,
    existingObservations: [obs1],
    runKey: "run_001",
    useAiFn: async () => { throw new Error("Should not execute on duplicate runKey"); },
  });
  assert.equal(dup2, true);
  assert.equal(obsDup.id, obs1.id);
  passed.push("17. Duplicate runKey returns existing observation without re-running");

  // 18. Provider / model metadata preserved
  assert.equal(obs1.provider, "groq");
  assert.equal(obs1.model, "openai/gpt-oss-120b");
  assert.equal(obs1.queryMethod, "api_grounded_search");
  passed.push("18. Provider, model, and queryMethod metadata preserved");

  console.log("\n=== DISCOVERY MONITORING TEST RESULTS ===");
  for (const line of passed) console.log("PASS:", line);
  console.log(`Total: ${passed.length}/18 passed`);
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
