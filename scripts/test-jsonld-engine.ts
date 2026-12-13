import assert from "assert/strict";
import { buildProductJsonLdResult } from "../lib/schema/product-jsonld";
import { validateProductJsonLd } from "../lib/schema/validator";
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
    tagline: "Clinical gentle skincare.",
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
    inventoryQty: 25,
    inStock: true,
    imageUrl: "https://cdn.shopify.com/serum.jpg",
    description: "Lightweight hydrating serum for everyday skincare routines.",
    ingredients: [],
    keySpecs: {},
    aiReadabilityScore: 80,
    schemaStatus: "optimized",
    faqStatus: "published",
    policyLinked: true,
    llmsIndexed: true,
    issues: [],
    faqs: [{ question: "How often to use?", answer: "Daily morning and night." }],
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

function makeProfile(settings: BrandSettings, product: ProductRecord): BrandProfile {
  const p = buildDefaultBrandProfile(settings, [product]);
  p.policies = buildDefaultPolicies(settings, p);
  return p;
}

const passed: string[] = [];

// 1. Approved product emits valid schema with public + approved facts
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  const profile = makeProfile(settings, p);
  const res = buildProductJsonLdResult(p, settings, profile);
  assert.equal(res.validation.valid, true);
  assert.ok(res.schemaTypes.includes("Product"));
  passed.push("1. Approved product emits structurally valid Product JSON-LD");
}

// 2. Unapproved product hides restricted claims but preserves public catalog facts
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = false;
  p.knowledge!.ingredients = { value: ["SecretActive"], source: "Merchant", sourceType: "merchant_input", status: "verified", updatedAt: now };
  const profile = makeProfile(settings, p);
  const res = buildProductJsonLdResult(p, settings, profile, { faqsVisibleOnPage: true });
  assert.ok(res.jsonLd.includes("Everyday Face Serum")); // public catalog kept
  assert.ok(res.jsonLd.includes("799")); // public price kept
  assert.ok(!res.jsonLd.includes("SecretActive")); // restricted claim blocked
  assert.ok(!res.schemaTypes.includes("FAQPage")); // FAQ blocked
  passed.push("2. Unapproved product keeps public catalog facts & blocks restricted knowledge");
}

// 3. Pending ingredient claim excluded
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.ingredients = { value: ["Niacinamide 10%"], source: "AI", sourceType: "ai_generated", status: "pending", updatedAt: now };
  const res = buildProductJsonLdResult(p, settings, makeProfile(settings, p));
  assert.ok(!res.jsonLd.includes("Niacinamide 10%"));
  passed.push("3. Pending ingredient claim never leaks into JSON-LD");
}

// 4. Verified ingredient claim included when approved
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.ingredients = { value: ["Niacinamide 5%"], source: "Merchant", sourceType: "merchant_input", status: "verified", updatedAt: now };
  const res = buildProductJsonLdResult(p, settings, makeProfile(settings, p));
  assert.ok(res.jsonLd.includes("Niacinamide 5%"));
  passed.push("4. Verified ingredient claim included on approved product");
}

// 5. Rejected benefit claim excluded
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.benefits = { value: ["Cures acne overnight"], source: "AI", sourceType: "ai_generated", status: "rejected", updatedAt: now };
  const res = buildProductJsonLdResult(p, settings, makeProfile(settings, p));
  assert.ok(!res.jsonLd.includes("Cures acne overnight"));
  passed.push("5. Rejected benefit claim excluded");
}

// 6. Approved FAQ included only when confirmed visible
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.faqVerification = "verified";
  const resHidden = buildProductJsonLdResult(p, settings, makeProfile(settings, p), { faqsVisibleOnPage: false });
  const resVisible = buildProductJsonLdResult(p, settings, makeProfile(settings, p), { faqsVisibleOnPage: true });
  assert.ok(!resHidden.schemaTypes.includes("FAQPage"));
  assert.ok(resVisible.schemaTypes.includes("FAQPage"));
  passed.push("6. Approved FAQ emits FAQPage only when confirmed visible on page");
}

// 7. Pending FAQ excluded even when visible
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  p.knowledge!.faqVerification = "pending";
  const res = buildProductJsonLdResult(p, settings, makeProfile(settings, p), { faqsVisibleOnPage: true });
  assert.ok(!res.schemaTypes.includes("FAQPage"));
  passed.push("7. Pending FAQ excluded even when faqsVisibleOnPage=true");
}

// 8. Approved shipping policy included
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  const profile = makeProfile(settings, p);
  profile.policies!.shipping = { value: "Free shipping across India", approved: true, updatedAt: now };
  const res = buildProductJsonLdResult(p, settings, profile);
  assert.ok(res.jsonLd.includes("OfferShippingDetails"));
  passed.push("8. Approved shipping policy attaches OfferShippingDetails");
}

// 9. Unapproved return policy excluded
{
  const settings = makeSettings();
  const p = makeProduct();
  p.knowledge!.approvedForDistribution = true;
  const profile = makeProfile(settings, p);
  profile.policies!.returns = { value: "14-day return window", approved: false, updatedAt: now };
  const res = buildProductJsonLdResult(p, settings, profile);
  assert.ok(!res.schemaTypes.includes("MerchantReturnPolicy"));
  passed.push("9. Unapproved return policy excluded");
}

// 10. Multiple product variants use ProductGroup + hasVariant
{
  const settings = makeSettings();
  const p = makeProduct({
    variants: [
      { id: "gid://shopify/ProductVariant/101", title: "30ml", sku: "SER-30", price: 799, inventoryQty: 10, inStock: true },
      { id: "gid://shopify/ProductVariant/102", title: "50ml", sku: "SER-50", price: 1199, inventoryQty: 0, inStock: false },
    ],
  });
  p.knowledge!.approvedForDistribution = true;
  const res = buildProductJsonLdResult(p, settings, makeProfile(settings, p));
  assert.equal(res.validation.valid, true);
  assert.ok(res.schemaTypes.includes("ProductGroup"));
  assert.ok(res.jsonLd.includes("SER-30") && res.jsonLd.includes("SER-50"));
  assert.ok(res.jsonLd.includes("799") && res.jsonLd.includes("1199"));
  passed.push("10. Multiple variants emit ProductGroup with distinct SKUs & prices");
}

// 11. Missing GTIN omitted cleanly with rich result warning
{
  const settings = makeSettings();
  const p = makeProduct({ gtin: undefined });
  const res = buildProductJsonLdResult(p, settings, makeProfile(settings, p));
  assert.ok(!res.jsonLd.includes('"gtin"'));
  assert.ok(res.validation.richResultWarnings.some((w) => w.code === "MISSING_GTIN"));
  passed.push("11. Missing GTIN omitted with Rich Results warning");
}

// 12. Untracked / missing inventory omits availability (does NOT guess OutOfStock)
{
  const settings = makeSettings();
  const p = makeProduct({ inventoryQty: 0, inStock: false });
  const res = buildProductJsonLdResult(p, settings, makeProfile(settings, p), { inventoryTracked: false });
  assert.ok(!res.jsonLd.includes("OutOfStock"));
  assert.ok(!res.jsonLd.includes("InStock"));
  passed.push("12. Untracked inventory omits availability rather than guessing");
}

// 13. Missing price omits Offer
{
  const settings = makeSettings();
  const p = makeProduct({ price: 0 });
  const res = buildProductJsonLdResult(p, settings, makeProfile(settings, p));
  assert.ok(!res.jsonLd.includes('"@type": "Offer"'));
  assert.ok(res.validation.richResultWarnings.some((w) => w.code === "MISSING_OFFER"));
  passed.push("13. Missing/zero price omits Offer cleanly");
}

// 14. Out-of-stock tracked product emits OutOfStock
{
  const settings = makeSettings();
  const p = makeProduct({ inventoryQty: 0, inStock: false });
  const res = buildProductJsonLdResult(p, settings, makeProfile(settings, p), { inventoryTracked: true });
  assert.ok(res.jsonLd.includes("https://schema.org/OutOfStock"));
  passed.push("14. Tracked out-of-stock product emits Schema.org OutOfStock");
}

// 15. Duplicate variant identifiers deduplicated & validator catches duplicate IDs
{
  const settings = makeSettings();
  const p = makeProduct({
    variants: [
      { id: "v_dup", title: "30ml", sku: "DUP", price: 799, inventoryQty: 5, inStock: true },
      { id: "v_dup", title: "30ml copy", sku: "DUP", price: 799, inventoryQty: 5, inStock: true },
    ],
  });
  const res = buildProductJsonLdResult(p, settings, makeProfile(settings, p));
  assert.equal(res.validation.valid, true);
  const badValidation = validateProductJsonLd(
    JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "Product", "@id": "#same", name: "A" },
        { "@type": "Product", "@id": "#same", name: "B" },
      ],
    })
  );
  assert.equal(badValidation.valid, false);
  assert.ok(badValidation.structuralErrors.some((e) => e.code === "DUPLICATE_ID"));
  passed.push("15. Duplicate variants deduplicated and validator flags duplicate @id");
}

// 16. Invalid product URL flagged by validator
{
  const badValidation = validateProductJsonLd(
    JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "Product", "@id": "#p", name: "A", url: "not-a-valid-url" },
      ],
    })
  );
  assert.equal(badValidation.valid, false);
  assert.ok(badValidation.structuralErrors.some((e) => e.code === "INVALID_PRODUCT_URL"));
  passed.push("16. Invalid product URL caught as structural error");
}

console.log("\n=== JSON-LD ENGINE TEST RESULTS ===");
for (const line of passed) console.log("PASS:", line);
console.log(`Total: ${passed.length}/16 passed`);
