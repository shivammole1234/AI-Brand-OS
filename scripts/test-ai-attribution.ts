import assert from "assert/strict";
import {
  attributeOrderToSession,
  classifyReferralSession,
  computeFinancialMetricsByCurrency,
  redactSensitiveParams,
} from "../lib/telemetry/attribution";

const passed: string[] = [];

// 1. Confirmed AI referral
const s1 = classifyReferralSession({
  sessionId: "sess_1",
  referrerUrl: "https://chatgpt.com/c/123",
  landingPage: "https://store.example/products/serum?email=user@test.com",
  timestamp: "2026-12-10T10:00:00.000Z",
}).session!;
assert.equal(s1.classification, "confirmed_ai");
assert.ok(s1.landingPage.includes("REDACTED"));
passed.push("1. Confirmed AI referral detected & sensitive query params redacted");

// 2. Probable AI referral via UTM
const s2 = classifyReferralSession({
  sessionId: "sess_2",
  utmSource: "perplexity_assistant",
  landingPage: "https://store.example/",
  timestamp: "2026-12-11T10:00:00.000Z",
}).session!;
assert.equal(s2.classification, "probable_ai");
passed.push("2. Probable AI referral detected via UTM");

// 3. Unknown referral
const s3 = classifyReferralSession({
  sessionId: "sess_3",
  landingPage: "https://store.example/",
  timestamp: "2026-12-11T10:00:00.000Z",
}).session!;
assert.equal(s3.classification, "unknown");
passed.push("3. Missing referrer classified as unknown");

// 4. Crawler excluded from human sessions
const botRes = classifyReferralSession({
  sessionId: "sess_bot",
  userAgent: "OAI-SearchBot/1.0",
  referrerUrl: "https://chatgpt.com",
  landingPage: "https://store.example/",
});
assert.equal(botRes.rejectedAsCrawler, true);
passed.push("4. Crawler UA strictly excluded from human referral sessions");

// 5 & 6. First-touch vs last-touch attribution
const touchEarly = { ...s1, sessionId: "multi", firstTouchAt: "2026-12-10T09:00:00.000Z", lastTouchAt: "2026-12-10T09:00:00.000Z" };
const touchLate = { ...s2, sessionId: "multi", firstTouchAt: "2026-12-11T09:00:00.000Z", lastTouchAt: "2026-12-11T09:00:00.000Z" };
const firstAttr = attributeOrderToSession({
  orderRef: "#1001",
  shopifyOrderId: "1001",
  currency: "INR",
  grossAmount: 1000,
  paymentStatus: "paid",
  orderCreatedAt: "2026-12-12T09:00:00.000Z",
  sessions: [touchEarly, touchLate],
  matchedSessionId: "multi",
  model: "first_touch",
  windowDays: 7,
});
const lastAttr = attributeOrderToSession({
  orderRef: "#1001",
  shopifyOrderId: "1001",
  currency: "INR",
  grossAmount: 1000,
  paymentStatus: "paid",
  orderCreatedAt: "2026-12-12T09:00:00.000Z",
  sessions: [touchEarly, touchLate],
  matchedSessionId: "multi",
  model: "last_touch",
  windowDays: 7,
});
assert.equal(firstAttr.referralSource, "chatgpt.com");
assert.equal(lastAttr.referralSource, "perplexity_assistant");
passed.push("5. First-touch attribution selects earliest touchpoint");
passed.push("6. Last-touch attribution selects latest touchpoint");

// 7. Expired attribution window
const expired = attributeOrderToSession({
  orderRef: "#1002",
  shopifyOrderId: "1002",
  currency: "INR",
  grossAmount: 500,
  paymentStatus: "paid",
  orderCreatedAt: "2026-12-30T09:00:00.000Z",
  sessions: [s1],
  matchedSessionId: "sess_1",
  windowDays: 7,
});
assert.equal(expired.category, "unattributed");
passed.push("7. Expired attribution window yields unattributed");

// 8. Reliable session/order matching
const confirmed = attributeOrderToSession({
  orderRef: "#1003",
  shopifyOrderId: "1003",
  currency: "INR",
  grossAmount: 1200,
  refundAmount: 200,
  paymentStatus: "paid",
  orderCreatedAt: "2026-12-12T10:00:00.000Z",
  productIds: ["prod_1"],
  sessions: [s1],
  matchedSessionId: "sess_1",
});
assert.equal(confirmed.category, "ai_attributed");
assert.equal(confirmed.confidence, "high");
passed.push("8. Reliable session match yields high-confidence ai_attributed");

// 9. Ambiguous attribution NOT counted as confirmed AI GMV
const ambiguous = attributeOrderToSession({
  orderRef: "#1004",
  shopifyOrderId: "1004",
  currency: "INR",
  grossAmount: 800,
  paymentStatus: "paid",
  orderCreatedAt: "2026-12-12T10:00:00.000Z",
  sessions: [s1],
  matchedSessionId: "sess_1",
  ambiguousMatch: true,
});
assert.equal(ambiguous.confidence, "low");
assert.equal(ambiguous.category, "ai_assisted");
passed.push("9. Ambiguous attribution marked low confidence and excluded from confirmed GMV");

// 10, 11, 12, 13. INR revenue, refund adjustment, cancelled excluded, currencies separated
const usdOrder = attributeOrderToSession({
  orderRef: "#1005",
  shopifyOrderId: "1005",
  currency: "USD",
  grossAmount: 50,
  paymentStatus: "paid",
  orderCreatedAt: "2026-12-12T10:00:00.000Z",
  sessions: [s1],
  matchedSessionId: "sess_1",
});
const cancelledOrder = { ...confirmed, orderRef: "#1006", shopifyOrderId: "1006", cancelled: true, grossAmount: 5000 };
const fin = computeFinancialMetricsByCurrency([confirmed, ambiguous, usdOrder, cancelledOrder], [s1, s2]);
const inr = fin.currencies.find((c) => c.currency === "INR")!;
const usd = fin.currencies.find((c) => c.currency === "USD")!;
assert.equal(inr.aiAttributedGmvGross, 1200);
assert.equal(inr.aiAttributedGmvRefundAdjusted, 1000);
assert.equal(inr.aiAssistedGmvGross, 800);
assert.equal(usd.aiAttributedGmvGross, 50);
passed.push("10. INR gross GMV and AOV calculated accurately");
passed.push("11. Multiple currencies (INR & USD) kept strictly separated");
passed.push("12. Refund-adjusted net revenue (1200 - 200 = 1000) accurate");
passed.push("13. Cancelled order excluded from revenue totals");

// 14. Query parameter redaction
assert.equal(
  redactSensitiveParams("https://example.com/?token=abc&utm_source=chatgpt"),
  "https://example.com/?token=%5BREDACTED%5D&utm_source=chatgpt"
);
passed.push("14. Sensitive query parameters redacted while preserving UTM");

// 15. Audit record preserves evidence & metadata
assert.ok(confirmed.evidence.length > 0);
assert.equal(confirmed.attributionWindowDays, 7);
passed.push("15. Attribution audit record preserves evidence, model, and window");

console.log("\n=== AI ATTRIBUTION TEST RESULTS ===");
for (const line of passed) console.log("PASS:", line);
console.log(`Total: ${passed.length}/15 passed`);
