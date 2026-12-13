import assert from "assert/strict";
import {
  applyContentEdit,
  applyContentRegeneration,
  canPublishContentAsset,
  extractVerifiedContext,
  generateContentAsset,
} from "../lib/content/generator";
import { validateContentAsset } from "../lib/content/validator";
import { buildLlmsTxtResult } from "../lib/llms/generator";
import { buildProductJsonLdResult } from "../lib/schema/product-jsonld";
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

function makeProduct(): ProductRecord {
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
    description: "Gentle everyday face serum designed for daily hydration.",
    ingredients: [],
    keySpecs: {},
    aiReadabilityScore: 80,
    schemaStatus: "optimized",
    faqStatus: "published",
    policyLinked: true,
    llmsIndexed: true,
    issues: [],
    faqs: [{ question: "When to use?", answer: "Morning and night." }],
    generatedJsonLd: null,
    shopifyPushStatus: "idle",
    lastPushedAt: null,
    lastAuditedAt: now,
    aiCitationsCount: 0,
    hallucinationRisk: "low",
    vendor: "My Own Skin Care",
    canonicalUrl: "https://my-test-kk7pxraw.myshopify.com/products/everyday-face-serum",
  };
  const profile = buildDefaultBrandProfile(settings, [base]);
  profile.policies = buildDefaultPolicies(settings, profile);
  base.knowledge = buildProductKnowledgeFromRecord(base, profile, settings);
  return base;
}

function makeProfile(settings: BrandSettings, product: ProductRecord): BrandProfile {
  const p = buildDefaultBrandProfile(settings, [product]);
  p.policies = buildDefaultPolicies(settings, p);
  return p;
}

const mockAi = async () => ({
  text: "Everyday Face Serum is priced at ₹799 INR for daily skincare routines.",
  provider: "groq" as const,
  model: "openai/gpt-oss-120b",
  latencyMs: 12,
  requestId: "req_test",
  usedSearchGrounding: false,
  citedUrls: [],
  groundingQueries: [],
  fallbackUsed: false,
});

async function run() {
  const passed: string[] = [];
  const settings = makeSettings();

  // 1. AI-generated content starts as draft
  const product = makeProduct();
  const profile = makeProfile(settings, product);
  const asset = await generateContentAsset({
    type: "product_description",
    product,
    brandProfile: profile,
    useAiFn: mockAi,
  });
  assert.equal(asset.status, "draft");
  passed.push("1. AI-generated content starts as draft");

  // 2. Generation uses verified source facts
  assert.ok(asset.sourceFactFields.includes("product.title"));
  assert.ok(asset.sourceFactFields.includes("product.price"));
  passed.push("2. Generation uses verified source facts");

  // 3. Pending product facts excluded from generation context
  product.knowledge!.ingredients = { value: ["PendingSecret"], source: "AI", sourceType: "ai_generated", status: "pending", updatedAt: now };
  const ctxPending = extractVerifiedContext(product, profile);
  assert.ok(!ctxPending.contextLines.join("\n").includes("PendingSecret"));
  passed.push("3. Pending product facts excluded from trusted context");

  // 4. Rejected facts excluded from generation context
  product.knowledge!.benefits = { value: ["RejectedMiracle"], source: "AI", sourceType: "ai_generated", status: "rejected", updatedAt: now };
  const ctxRejected = extractVerifiedContext(product, profile);
  assert.ok(!ctxRejected.contextLines.join("\n").includes("RejectedMiracle"));
  passed.push("4. Rejected facts excluded from trusted context");

  // 5. Missing facts reported instead of fabricated
  assert.ok(ctxRejected.missingFacts.includes("Verified ingredients list"));
  passed.push("5. Missing facts explicitly tracked (not fabricated)");

  // 6. Editing approved content invalidates approval back to draft
  const approvedAsset = { ...asset, status: "approved" as const };
  const edited = applyContentEdit(approvedAsset, { body: "Everyday Face Serum updated description at ₹799 INR." }, product);
  assert.equal(edited.status, "draft");
  passed.push("6. Editing approved asset invalidates approval back to draft");

  // 7. Regeneration preserves previous approved version
  const regenerated = applyContentRegeneration(
    approvedAsset,
    "New regenerated draft text for review.",
    { provider: "groq", model: "openai/gpt-oss-120b" },
    product
  );
  assert.equal(regenerated.status, "approved");
  assert.equal(regenerated.body, approvedAsset.body);
  assert.equal(regenerated.versions.length, 2);
  passed.push("7. Regeneration preserves previous approved version intact");

  // 8. Rejected content cannot be published
  const rejectedCheck = canPublishContentAsset({ ...asset, status: "rejected" });
  assert.equal(rejectedCheck.allowed, false);
  passed.push("8. Rejected content cannot be published");

  // 9. Unapproved (draft) content cannot be published
  const draftCheck = canPublishContentAsset({ ...asset, status: "draft" });
  assert.equal(draftCheck.allowed, false);
  passed.push("9. Unapproved draft content cannot be published");

  // 10. Approved valid content can be published
  const okCheck = canPublishContentAsset(approvedAsset);
  assert.equal(okCheck.allowed, true);
  passed.push("10. Approved valid content can be published");

  // 11. Unsupported medical claim fails validation
  const badVal = validateContentAsset({
    body: "This serum cures eczema permanently and is 100% guaranteed!",
    sourceFactFields: ["product.title"],
    missingFacts: [],
    product,
  });
  assert.equal(badVal.valid, false);
  passed.push("11. Unsupported medical/guarantee claims fail validation");

  // 12. Draft content excluded from llms.txt (unapproved product)
  product.knowledge!.approvedForDistribution = false;
  const llms = buildLlmsTxtResult(settings, [product], profile);
  assert.equal(llms.includedProductsCount, 0);
  passed.push("12. Draft/unapproved content excluded from llms.txt");

  // 13. Unapproved FAQs excluded from JSON-LD
  product.knowledge!.approvedForDistribution = true;
  product.knowledge!.faqVerification = "pending";
  const schemaPending = buildProductJsonLdResult(product, settings, profile, { faqsVisibleOnPage: true });
  assert.ok(!schemaPending.schemaTypes.includes("FAQPage"));
  passed.push("13. Unapproved FAQs excluded from JSON-LD");

  // 14. Approved visible FAQs match FAQPage JSON-LD
  product.knowledge!.faqVerification = "verified";
  const schemaVisible = buildProductJsonLdResult(product, settings, profile, { faqsVisibleOnPage: true });
  assert.ok(schemaVisible.schemaTypes.includes("FAQPage"));
  assert.ok(schemaVisible.jsonLd.includes("When to use?"));
  passed.push("14. FAQPage JSON-LD matches visible approved FAQs");

  // 15. Existing product knowledge unchanged by content generation
  const origDesc = product.description;
  await generateContentAsset({ type: "product_summary", product, brandProfile: profile, useAiFn: mockAi });
  assert.equal(product.description, origDesc);
  passed.push("15. Existing product knowledge remains unchanged by generation");

  // 16. Version history tracks initial + edit + regeneration accurately
  const vHistory = applyContentEdit(regenerated, { body: "Merchant refined body copy for ₹799 INR." }, product);
  assert.equal(vHistory.versions.length, 3);
  assert.equal(vHistory.versions[0].createdBy, "ai");
  assert.equal(vHistory.versions[1].createdBy, "ai");
  assert.equal(vHistory.versions[2].createdBy, "merchant");
  passed.push("16. Version history records AI and merchant revisions accurately");

  console.log("\n=== CONTENT STUDIO TEST RESULTS ===");
  for (const line of passed) console.log("PASS:", line);
  console.log(`Total: ${passed.length}/16 passed`);
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
