import { NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { auditProduct, generateLlmsTxt } from "@/lib/audit";

export async function GET() {
  try {
    const store = await readStore();
    return NextResponse.json({
      products: store.products,
      settings: store.settings,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load products" },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const store = await readStore();
    const now = new Date().toISOString();

    store.products = store.products.map((product) => {
      const result = auditProduct(product);
      return {
        ...product,
        aiReadabilityScore: result.score,
        issues: result.issues,
        hallucinationRisk: result.hallucinationRisk,
        lastAuditedAt: now,
      };
    });

    store.llmsTxtContent = generateLlmsTxt(store.settings, store.products);
    await writeStore(store);

    return NextResponse.json({
      products: store.products,
      message: `Audited ${store.products.length} products successfully.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Audit failed" },
      { status: 500 }
    );
  }
}
