import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import {
  CRAWLER_REGISTRY,
  MAX_CRAWLER_PAYLOAD_BYTES,
  computeCrawlerMetrics,
  normalizeCrawlerEvent,
} from "@/lib/telemetry/crawler";
import { TelemetryV2State } from "@/lib/types";

function ensureTelemetry(store: { telemetryV2?: TelemetryV2State }): TelemetryV2State {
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
  return store.telemetryV2;
}

export async function GET(req: NextRequest) {
  try {
    const store = await readStore();
    const state = ensureTelemetry(store);
    const sp = req.nextUrl.searchParams;
    const httpStatusRaw = sp.get("httpStatus");

    const metrics = computeCrawlerMetrics(state.crawlerEvents, {
      crawler: sp.get("crawler") || undefined,
      verificationStatus: sp.get("verificationStatus") || undefined,
      httpStatus: httpStatusRaw ? Number(httpStatusRaw) : undefined,
      productHandle: sp.get("productHandle") || undefined,
      fromIso: sp.get("from") || undefined,
      toIso: sp.get("to") || undefined,
    });

    return NextResponse.json({
      metrics,
      events: state.crawlerEvents.slice(0, 100),
      registry: CRAWLER_REGISTRY,
      coverageNote:
        "Reflects ONLY events delivered to connected log sources or app-controlled routes. Shopify storefront HTTP logs are not automatically exposed to this app.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load crawler telemetry" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const secret = process.env.TELEMETRY_INGEST_SECRET?.trim();
  const provided = req.headers.get("x-telemetry-secret")?.trim();
  if (!secret || !provided || provided !== secret) {
    return NextResponse.json(
      { error: "Unauthorized telemetry ingestion request." },
      { status: 401 }
    );
  }

  const rawText = await req.text();
  if (Buffer.byteLength(rawText, "utf8") > MAX_CRAWLER_PAYLOAD_BYTES) {
    return NextResponse.json(
      { error: "Payload exceeds 64 KB ingestion limit." },
      { status: 413 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const { event, error } = normalizeCrawlerEvent({
    id: String(body.id || ""),
    timestamp: typeof body.timestamp === "string" ? body.timestamp : undefined,
    userAgent: String(body.userAgent || ""),
    requestedUrl: String(body.requestedUrl || ""),
    httpStatus: typeof body.httpStatus === "number" ? body.httpStatus : undefined,
    referrer: typeof body.referrer === "string" ? body.referrer : undefined,
    collectionSource: String(body.collectionSource || ""),
    ipVerified:
      typeof body.ipVerified === "boolean" ? body.ipVerified : undefined,
    suspectedSpoof: Boolean(body.suspectedSpoof),
    productId: typeof body.productId === "string" ? body.productId : undefined,
    productHandle:
      typeof body.productHandle === "string" ? body.productHandle : undefined,
  });

  if (error || !event) {
    return NextResponse.json({ error: error || "Invalid event" }, { status: 400 });
  }

  const store = await readStore();
  const state = ensureTelemetry(store);

  if (state.crawlerEvents.some((e) => e.id === event.id)) {
    return NextResponse.json({ duplicate: true, eventId: event.id });
  }

  state.crawlerEvents.unshift(event);
  state.crawlerEvents = state.crawlerEvents.slice(0, 500); // Bounded storage
  await writeStore(store);

  return NextResponse.json({ accepted: true, event });
}
