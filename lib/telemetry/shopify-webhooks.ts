import crypto from "crypto";
import { OrderAttributionRecord, TelemetryV2State } from "../types";
import { attributeOrderToSession } from "./attribution";

export function verifyShopifyWebhookHmac(
  rawBody: string,
  hmacHeader: string | null,
  secret: string | undefined
): boolean {
  if (!hmacHeader || !secret) return false;
  const computed = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("base64");

  const a = Buffer.from(computed, "utf8");
  const b = Buffer.from(hmacHeader.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface WebhookProcessResult {
  status: "processed" | "duplicate" | "ignored" | "invalid";
  message: string;
  orderAttribution?: OrderAttributionRecord;
}

/**
 * Idempotently processes Shopify order lifecycle webhooks while stripping
 * ALL customer PII (no name, email, phone, address, or payment details).
 */
export function processShopifyOrderWebhook(params: {
  topic: string;
  webhookId: string;
  payload: Record<string, unknown>;
  state: TelemetryV2State;
}): WebhookProcessResult {
  const { topic, webhookId, payload, state } = params;

  if (!webhookId || !topic) {
    return { status: "invalid", message: "Missing webhook ID or topic." };
  }

  // Idempotency / replay prevention
  if (state.processedWebhooks.some((w) => w.webhookId === webhookId)) {
    return {
      status: "duplicate",
      message: `Webhook ${webhookId} already processed.`,
    };
  }

  const orderId = String(payload.order_id ?? payload.id ?? "").trim();
  if (!orderId) {
    return { status: "invalid", message: "Missing required order identifier." };
  }

  const orderRef = String(payload.name || `#${orderId}`);
  const now = new Date().toISOString();

  if (topic === "refunds/create") {
    const existing = state.orderAttributions.find(
      (o) => o.shopifyOrderId === orderId
    );
    const refundLineSum = Array.isArray(payload.transactions)
      ? (payload.transactions as Array<Record<string, unknown>>).reduce(
          (sum, t) => sum + (parseFloat(String(t.amount || 0)) || 0),
          0
        )
      : 0;
    if (existing) {
      existing.refundAmount = Math.max(0, existing.refundAmount + refundLineSum);
      existing.paymentStatus = "refunded";
      existing.processedAt = now;
    }
    state.processedWebhooks.unshift({ webhookId, topic, processedAt: now, orderRef });
    return {
      status: "processed",
      message: `Reconciled refund for order ${orderRef}.`,
      orderAttribution: existing,
    };
  }

  if (topic === "orders/cancelled") {
    const existing = state.orderAttributions.find(
      (o) => o.shopifyOrderId === orderId
    );
    if (existing) {
      existing.cancelled = true;
      existing.paymentStatus = "cancelled";
      existing.processedAt = now;
    }
    state.processedWebhooks.unshift({ webhookId, topic, processedAt: now, orderRef });
    return {
      status: "processed",
      message: `Marked order ${orderRef} cancelled.`,
      orderAttribution: existing,
    };
  }

  if (topic === "orders/create" || topic === "orders/paid") {
    const currency = String(payload.currency || "INR").toUpperCase();
    const grossAmount = parseFloat(String(payload.total_price || "0")) || 0;
    const orderCreatedAt = String(payload.created_at || now);

    // Extract optional first-party attribution ID from note_attributes only (no PII)
    const noteAttrs = Array.isArray(payload.note_attributes)
      ? (payload.note_attributes as Array<{ name?: string; value?: string }>)
      : [];
    const sessionAttr = noteAttrs.find(
      (a) => a?.name === "ai_brand_os_session_id"
    )?.value;

    const productIds = Array.isArray(payload.line_items)
      ? (payload.line_items as Array<Record<string, unknown>>)
          .map((li) => (li.product_id ? `prod_${li.product_id}` : ""))
          .filter(Boolean)
      : [];

    const existingIdx = state.orderAttributions.findIndex(
      (o) => o.shopifyOrderId === orderId
    );
    const attribution = attributeOrderToSession({
      orderRef,
      shopifyOrderId: orderId,
      currency,
      grossAmount,
      refundAmount:
        existingIdx >= 0 ? state.orderAttributions[existingIdx].refundAmount : 0,
      cancelled:
        existingIdx >= 0 ? state.orderAttributions[existingIdx].cancelled : false,
      paymentStatus: topic === "orders/paid" ? "paid" : "created",
      orderCreatedAt,
      productIds,
      sessions: state.referralSessions,
      matchedSessionId: sessionAttr,
      model: state.attributionModel,
      windowDays: state.attributionWindowDays,
    });

    if (existingIdx >= 0) {
      state.orderAttributions[existingIdx] = attribution;
    } else {
      state.orderAttributions.unshift(attribution);
    }

    state.processedWebhooks.unshift({ webhookId, topic, processedAt: now, orderRef });
    return {
      status: "processed",
      message: `Processed ${topic} for ${orderRef}.`,
      orderAttribution: attribution,
    };
  }

  return { status: "ignored", message: `Ignored unsupported topic: ${topic}` };
}
