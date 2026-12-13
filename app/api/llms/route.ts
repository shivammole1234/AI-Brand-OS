import { NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { generateLlmsTxt } from "@/lib/audit";

export async function GET() {
  try {
    const store = await readStore();
    return NextResponse.json({
      content: store.llmsTxtContent,
      indexedCount: store.products.filter((p) => p.llmsIndexed).length,
      totalProducts: store.products.length,
      lastUpdatedAt: store.lastUpdatedAt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load llms.txt" },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const store = await readStore();
    store.products = store.products.map((p) => ({
      ...p,
      llmsIndexed: true,
    }));
    store.llmsTxtContent = generateLlmsTxt(store.settings, store.products);
    await writeStore(store);

    return NextResponse.json({
      content: store.llmsTxtContent,
      indexedCount: store.products.length,
      totalProducts: store.products.length,
      message: `Regenerated /llms.txt with all ${store.products.length} products indexed.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to regenerate llms.txt" },
      { status: 500 }
    );
  }
}
