import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { generateProductJsonLd } from "@/lib/audit";
import { pushSchemaToShopify } from "@/lib/shopify";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = await readStore();
    const idx = store.products.findIndex((p) => p.id === id);

    if (idx === -1) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const product = store.products[idx];
    const jsonLd =
      product.generatedJsonLd || generateProductJsonLd(product, store.settings);

    const pushResult = await pushSchemaToShopify(product, jsonLd);

    store.products[idx] = {
      ...product,
      generatedJsonLd: jsonLd,
      shopifyPushStatus: pushResult.success ? "synced" : "failed",
      lastPushedAt: pushResult.success ? pushResult.pushedAt : product.lastPushedAt,
    };

    if (pushResult.success) {
      store.settings.lastShopifySync = pushResult.pushedAt;
    }

    await writeStore(store);

    return NextResponse.json({
      product: store.products[idx],
      pushResult,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Push to Shopify failed" },
      { status: 500 }
    );
  }
}
