import { NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { generateLlmsTxt } from "@/lib/audit";
import { BotTelemetryEvent } from "@/lib/types";

export async function GET(request: Request) {
  const store = await readStore();
  const content =
    store.llmsTxtContent || generateLlmsTxt(store.settings, store.products);

  // Record real crawler hits when /llms.txt is fetched
  try {
    const ua = request.headers.get("user-agent") || "";
    const botMatchers: Array<{ pattern: RegExp; name: BotTelemetryEvent["botName"] }> = [
      { pattern: /OAI-SearchBot/i, name: "OAI-SearchBot" },
      { pattern: /Google-Extended/i, name: "Google-Extended" },
      { pattern: /PerplexityBot/i, name: "PerplexityBot" },
      { pattern: /ClaudeBot/i, name: "ClaudeBot" },
      { pattern: /GPTBot/i, name: "GPTBot" },
    ];
    const matched = botMatchers.find((m) => m.pattern.test(ua));
    if (matched) {
      const allowed = store.settings.aiCrawlersAllowed[matched.name];
      const event: BotTelemetryEvent = {
        id: `bot_${Date.now()}`,
        botName: matched.name,
        path: "/llms.txt",
        statusCode: allowed ? 200 : 403,
        latencyMs: 12,
        bytesServed: Buffer.byteLength(content, "utf-8"),
        timestamp: new Date().toISOString(),
        userAgent: ua.slice(0, 180),
        parsedSuccessfully: allowed,
      };
      store.botEvents.unshift(event);
      store.botEvents = store.botEvents.slice(0, 100);
      await writeStore(store);
    }
  } catch {
    // Do not fail serving /llms.txt if telemetry write fails
  }

  return new NextResponse(content, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
