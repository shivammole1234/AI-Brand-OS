import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { buildProductKnowledgeFromRecord, ensureBrandProfile } from "@/lib/knowledge";
import { generateProductReviewSuggestions } from "@/lib/ai-suggestions";
import { AllProvidersFailedError, DEFAULT_USER_ERROR_MESSAGE } from "@/lib/ai";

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

    const brandProfile = ensureBrandProfile(store);
    const product = store.products[idx];
    const suggestions = await generateProductReviewSuggestions(product, brandProfile);

    const knowledge =
      product.knowledge ||
      buildProductKnowledgeFromRecord(product, brandProfile, store.settings);

    // AI suggestions are stored separately and NEVER auto-verified or published
    store.products[idx] = {
      ...product,
      knowledge: {
        ...knowledge,
        aiSuggestions: suggestions,
        updatedAt: new Date().toISOString(),
      },
    };

    await writeStore(store);

    return NextResponse.json({
      suggestions,
      message: "AI review suggestions drafted (marked unverified for your review).",
    });
  } catch (err) {
    if (err instanceof AllProvidersFailedError) {
      return NextResponse.json(
        { error: DEFAULT_USER_ERROR_MESSAGE },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : DEFAULT_USER_ERROR_MESSAGE },
      { status: 500 }
    );
  }
}
