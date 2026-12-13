import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { ensureBrandProfile } from "@/lib/knowledge";
import { buildLlmsTxtResult } from "@/lib/llms/generator";

export async function GET() {
  try {
    const store = await readStore();
    const brandProfile = ensureBrandProfile(store);
    const result = buildLlmsTxtResult(
      store.settings,
      store.products,
      brandProfile
    );
    const content = store.llmsTxtContent || result.content;

    return NextResponse.json({
      content,
      enabled: Boolean(store.settings.llmsTxtPublishingEnabled),
      indexedCount: result.includedProductsCount,
      totalProducts: store.products.length,
      includedProductsCount: result.includedProductsCount,
      excludedProductsCount: result.excludedProductsCount,
      includedPoliciesCount: result.includedPoliciesCount,
      excludedPoliciesCount: result.excludedPoliciesCount,
      includedFaqsCount: result.includedFaqsCount,
      lastGeneratedAt: store.settings.llmsTxtLastGeneratedAt || result.generatedAt,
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
    const brandProfile = ensureBrandProfile(store);
    const result = buildLlmsTxtResult(
      store.settings,
      store.products,
      brandProfile
    );

    store.llmsTxtContent = result.content;
    store.settings.llmsTxtLastGeneratedAt = result.generatedAt;
    // Update llmsIndexed truthfully to match approvedForDistribution
    store.products = store.products.map((p) => ({
      ...p,
      llmsIndexed: p.knowledge?.approvedForDistribution === true,
    }));

    await writeStore(store);

    return NextResponse.json({
      content: result.content,
      enabled: Boolean(store.settings.llmsTxtPublishingEnabled),
      indexedCount: result.includedProductsCount,
      totalProducts: store.products.length,
      includedProductsCount: result.includedProductsCount,
      excludedProductsCount: result.excludedProductsCount,
      includedPoliciesCount: result.includedPoliciesCount,
      excludedPoliciesCount: result.excludedPoliciesCount,
      includedFaqsCount: result.includedFaqsCount,
      lastGeneratedAt: result.generatedAt,
      message: `Regenerated /llms.txt with ${result.includedProductsCount} approved product(s) and ${result.includedPoliciesCount} approved polic${result.includedPoliciesCount === 1 ? "y" : "ies"}.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to regenerate llms.txt" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const store = await readStore();
    const enabled = Boolean(body.enabled);
    store.settings.llmsTxtPublishingEnabled = enabled;

    // Ensure fresh approval-gated content exists when enabling
    if (enabled && !store.llmsTxtContent) {
      const brandProfile = ensureBrandProfile(store);
      const result = buildLlmsTxtResult(
        store.settings,
        store.products,
        brandProfile
      );
      store.llmsTxtContent = result.content;
      store.settings.llmsTxtLastGeneratedAt = result.generatedAt;
    }

    await writeStore(store);

    return NextResponse.json({
      enabled,
      message: enabled
        ? "Public /llms.txt publishing enabled."
        : "Public /llms.txt publishing disabled (endpoint now returns 404).",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update publishing status" },
      { status: 500 }
    );
  }
}
