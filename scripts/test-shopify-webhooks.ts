import assert from "assert/strict";
import crypto from "crypto";
import {
  processShopifyOrderWebhook,
  verifyShopifyWebhookHmac,
} from "../lib/telemetry/shopify-webhooks";
import { TelemetryV2State } from "../lib/types";

const passed: string[] = [];
const SECRET = "test_shopify_secret_key";

function sign(raw: string): string {
  return crypto.createHmac("sha256", SECRET).update(raw, "utf8").digest("base64");
}

function makeState(): TelemetryV2State {
  return {
    crawlerEvents: [],
    referralSessions: [
      {
        sessionId: "sess_abc",
        classification: "confirmed_ai",
        evidence: "chatgpt.com",
        sourceDomain: "chatgpt.com",
        landingPage: "https://store.example/",
        firstTouchAt: "2026-12-12T10:00:00.000Z",
        lastTouchAt: "2026-12-12T10:00:00.000Z",
        expiresAt: "2026-12-19T10:00:00.000Z",
      },
    ],
    orderAttributions: [],
    processedWebhooks: [],
    attributionModel: "last_touch",
    attributionWindowDays: 7,
    retentionDays: 90,
  };
}

const rawSample = JSON.stringify({ id: 9001, name: "#9001", total_price: "1499.00", currency: "INR" });

// 1. Valid HMAC
assert.equal(verifyShopifyWebhookHmac(rawSample, sign(rawSample), SECRET), true);
passed.push("1. Valid Shopify HMAC-SHA256 accepted");

// 2. Invalid HMAC
assert.equal(verifyShopifyWebhookHmac(rawSample, "invalid_hmac_sig", SECRET), false);
passed.push("2. Invalid HMAC signature rejected");

// 3. Order creation + PII exclusion
const state = makeState();
const createRes = processShopifyOrderWebhook({
  topic: "orders/create",
  webhookId: "wh_1",
  payload: {
    id: 9001,
    name: "#9001",
    currency: "INR",
    total_price: "1499.00",
    created_at: "2026-12-12T12:00:00.000Z",
    email: "secret-customer@example.com",
    shipping_address: { address1: "123 Secret St" },
    note_attributes: [{ name: "ai_brand_os_session_id", value: "sess_abc" }],
    line_items: [{ product_id: 111 }],
  },
  state,
});
assert.equal(createRes.status, "processed");
assert.equal(createRes.orderAttribution?.category, "ai_attributed");
const serialized = JSON.stringify(state.orderAttributions[0]);
assert.ok(!serialized.includes("secret-customer@example.com"));
assert.ok(!serialized.includes("123 Secret St"));
passed.push("3. Order creation attributed cleanly");
passed.push("4. Customer email and shipping address strictly excluded (no PII)");

// 5 & 6. Duplicate webhook / replay prevented
const dupRes = processShopifyOrderWebhook({
  topic: "orders/create",
  webhookId: "wh_1",
  payload: { id: 9001, name: "#9001", total_price: "1499.00", currency: "INR" },
  state,
});
assert.equal(dupRes.status, "duplicate");
assert.equal(state.orderAttributions.length, 1);
passed.push("5. Duplicate webhook rejected idempotently");
passed.push("6. Replay prevented via processedWebhooks registry");

// 7. Missing required fields rejected
const badRes = processShopifyOrderWebhook({
  topic: "orders/create",
  webhookId: "wh_bad",
  payload: {},
  state,
});
assert.equal(badRes.status, "invalid");
passed.push("7. Missing required order ID rejected");

// 8. Order paid updates paymentStatus
const paidRes = processShopifyOrderWebhook({
  topic: "orders/paid",
  webhookId: "wh_2",
  payload: {
    id: 9001,
    name: "#9001",
    currency: "INR",
    total_price: "1499.00",
    created_at: "2026-12-12T12:00:00.000Z",
    note_attributes: [{ name: "ai_brand_os_session_id", value: "sess_abc" }],
  },
  state,
});
assert.equal(paidRes.orderAttribution?.paymentStatus, "paid");
passed.push("8. orders/paid updates payment status cleanly");

// 9. Refund reconciliation
const refRes = processShopifyOrderWebhook({
  topic: "refunds/create",
  webhookId: "wh_3",
  payload: { order_id: 9001, transactions: [{ amount: "300.00" }] },
  state,
});
assert.equal(refRes.orderAttribution?.refundAmount, 300);
assert.equal(refRes.orderAttribution?.paymentStatus, "refunded");
passed.push("9. refunds/create reconciles refund amount accurately");

// 10. Cancellation event
const canRes = processShopifyOrderWebhook({
  topic: "orders/cancelled",
  webhookId: "wh_4",
  payload: { id: 9001, name: "#9001" },
  state,
});
assert.equal(canRes.orderAttribution?.cancelled, true);
assert.equal(canRes.orderAttribution?.paymentStatus, "cancelled");
passed.push("10. orders/cancelled marks order cancelled accurately");

console.log("\n=== SHOPIFY WEBHOOK TEST RESULTS ===");
for (const line of passed) console.log("PASS:", line);
console.log(`Total: ${passed.length}/10 passed`);
