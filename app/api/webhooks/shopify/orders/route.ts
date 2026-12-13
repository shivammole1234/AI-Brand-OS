import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import {
  processShopifyOrderWebhook,
  verifyShopifyWebhookHmac,
} from "@/lib/telemetry/shopify-webhooks";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const hmacHeader = req.headers.get("x-shopify-hmac-sha256");
  const topic = req.headers.get("x-shopify-topic") || "";
  const webhookId = req.headers.get("x-shopify-webhook-id") || "";
  const secret = process.env.SHOPIFY_CLIENT_SECRET?.trim();

  if (!verifyShopifyWebhookHmac(rawBody, hmacHeader, secret)) {
    return NextResponse.json({ error: "Invalid webhook HMAC signature." }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON webhook payload." }, { status: 400 });
  }

  const store = await readStore();
  if (!store.telemetryV2) {
    store.telemetryV2 = {
      crawlerEvents: [],
      referralSessions: [],
      orderAttributions: [],
      processedWebhooks: [],
      attributionModel: "last_touch",
      attributionWindowDays: 7,
      retentionDays: 90,
    };
  }

  const result = processShopifyOrderWebhook({
    topic,
    webhookId,
    payload,
    state: store.telemetryV2,
  });

  if (result.status === "invalid") {
    return NextResponse.json({ error: result.message }, { status: 400 });
  }

  await writeStore(store);
  return NextResponse.json({ status: result.status, message: result.message });
}
