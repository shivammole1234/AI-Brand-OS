import { NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { BotTelemetryEvent } from "@/lib/types";

export async function GET() {
  try {
    const store = await readStore();
    return NextResponse.json({
      botEvents: store.botEvents,
      dailyBotMetrics: store.dailyBotMetrics,
      orders: store.orders,
      aiCrawlersAllowed: store.settings.aiCrawlersAllowed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load telemetry" },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const store = await readStore();
    const bots: BotTelemetryEvent["botName"][] = [
      "OAI-SearchBot",
      "Google-Extended",
      "PerplexityBot",
      "ClaudeBot",
    ];
    const pickedBot = bots[Math.floor(Math.random() * bots.length)];
    const pickedProduct =
      store.products[Math.floor(Math.random() * store.products.length)];
    const path =
      Math.random() > 0.35 ? `/products/${pickedProduct.handle}` : "/llms.txt";
    const allowed = store.settings.aiCrawlersAllowed[pickedBot];

    const newEvent: BotTelemetryEvent = {
      id: `bot_${Date.now()}`,
      botName: pickedBot,
      path,
      statusCode: allowed ? 200 : 403,
      latencyMs: allowed ? 65 + Math.floor(Math.random() * 140) : 28,
      bytesServed: path === "/llms.txt" ? 4120 : 21000 + Math.floor(Math.random() * 9000),
      timestamp: new Date().toISOString(),
      userAgent: `${pickedBot}/1.0 (AI Brand OS Telemetry Probe)`,
      parsedSuccessfully: allowed,
    };

    store.botEvents.unshift(newEvent);
    store.botEvents = store.botEvents.slice(0, 40);

    const lastDay = store.dailyBotMetrics[store.dailyBotMetrics.length - 1];
    if (lastDay && allowed && pickedBot !== "GPTBot") {
      lastDay[pickedBot] += 1;
      lastDay.total += 1;
    }

    await writeStore(store);

    return NextResponse.json({
      event: newEvent,
      dailyBotMetrics: store.dailyBotMetrics,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to simulate bot hit" },
      { status: 500 }
    );
  }
}
