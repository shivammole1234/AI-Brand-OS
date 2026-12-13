import { NextRequest, NextResponse } from "next/server";
import { readStore, resetStore, writeStore } from "@/lib/db";
import { testShopifyConnection } from "@/lib/shopify";
import { generateLlmsTxt } from "@/lib/audit";

export async function GET() {
  try {
    const store = await readStore();
    return NextResponse.json({
      settings: store.settings,
      envStatus: {
        shopifyDomain: process.env.SHOPIFY_STORE_DOMAIN || "",
        hasShopifyClientId: Boolean(process.env.SHOPIFY_CLIENT_ID?.trim()),
        hasShopifyClientSecret: Boolean(process.env.SHOPIFY_CLIENT_SECRET?.trim()),
        hasShopifyAdminToken: Boolean(process.env.SHOPIFY_ADMIN_TOKEN?.trim()),
        hasGeminiApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const store = await readStore();

    store.settings = {
      ...store.settings,
      brandName: body.brandName ?? store.settings.brandName,
      tagline: body.tagline ?? store.settings.tagline,
      storefrontUrl: body.storefrontUrl ?? store.settings.storefrontUrl,
      supportEmail: body.supportEmail ?? store.settings.supportEmail,
      returnWindowDays:
        typeof body.returnWindowDays === "number"
          ? body.returnWindowDays
          : store.settings.returnWindowDays,
      freeShippingThreshold:
        typeof body.freeShippingThreshold === "number"
          ? body.freeShippingThreshold
          : store.settings.freeShippingThreshold,
      codAvailable:
        typeof body.codAvailable === "boolean"
          ? body.codAvailable
          : store.settings.codAvailable,
      aiCrawlersAllowed: body.aiCrawlersAllowed
        ? { ...store.settings.aiCrawlersAllowed, ...body.aiCrawlersAllowed }
        : store.settings.aiCrawlersAllowed,
    };

    store.llmsTxtContent = generateLlmsTxt(store.settings, store.products);
    await writeStore(store);

    return NextResponse.json({ settings: store.settings, message: "Settings saved." });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (body.action === "reset_demo" || body.action === "clear_cache") {
      const cleared = await resetStore();
      return NextResponse.json({
        settings: cleared.settings,
        message: "Local cache cleared. Click 'Sync Live Shopify' to re-fetch live store data.",
      });
    }

    const result = await testShopifyConnection();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Action failed" },
      { status: 500 }
    );
  }
}
