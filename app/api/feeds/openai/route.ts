import { NextRequest, NextResponse } from "next/server";
import { readStore } from "@/lib/db";
import { ensureBrandProfile } from "@/lib/knowledge";
import { buildOpenAiDiscoveryFeed } from "@/lib/feeds/openai-discovery";

export async function GET(req: NextRequest) {
  try {
    const store = await readStore();
    const brandProfile = ensureBrandProfile(store);
    const sp = req.nextUrl.searchParams;
    const storeCountry = (sp.get("storeCountry") || store.settings.country || "IN").toUpperCase();
    const targetParam = sp.get("targetCountries") || storeCountry;
    const targetCountries = targetParam
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const currency = (sp.get("currency") || store.settings.currency || "INR").toUpperCase();
    const download = sp.get("download") === "1";

    const result = buildOpenAiDiscoveryFeed(
      store.products,
      store.settings,
      brandProfile,
      { storeCountry, targetCountries, currency }
    );

    if (download) {
      return new NextResponse(result.content, {
        status: 200,
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Content-Disposition": 'attachment; filename="openai-product-discovery.jsonl"',
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate OpenAI feed" },
      { status: 500 }
    );
  }
}
