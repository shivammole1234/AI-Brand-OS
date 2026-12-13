import { NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { fetchLiveShopifyCatalog } from "@/lib/shopify";

export async function POST() {
  try {
    const store = await readStore();
    const result = await fetchLiveShopifyCatalog(
      store.settings,
      store.products,
      store.brandProfile
    );

    store.settings = { ...store.settings, ...result.settingsPatch };
    store.products = result.products;
    store.orders = result.orders;
    store.llmsTxtContent = result.llmsTxtContent;

    await writeStore(store);

    return NextResponse.json({
      success: true,
      shopName: result.shopName,
      productCount: result.productCount,
      orderCount: result.orderCount,
      syncedAt: result.syncedAt,
      message: `Synced ${result.productCount} products and ${result.orderCount} orders from ${result.shopName}.`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Live Shopify sync failed",
      },
      { status: 500 }
    );
  }
}
