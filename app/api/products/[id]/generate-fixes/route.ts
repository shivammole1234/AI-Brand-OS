import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { auditProduct, generateLlmsTxt, generateProductJsonLd } from "@/lib/audit";
import { generateFaqsWithGemini } from "@/lib/gemini";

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

    const product = store.products[idx];
    const faqs = await generateFaqsWithGemini(product, store.settings);

    const updatedProduct = {
      ...product,
      faqs,
      faqStatus: "published" as const,
      schemaStatus: "optimized" as const,
      policyLinked: true,
      llmsIndexed: true,
      shopifyPushStatus: "pending" as const,
      lastAuditedAt: new Date().toISOString(),
      // AI-generated FAQs MUST remain pending until merchant verifies them
      knowledge: product.knowledge
        ? {
            ...product.knowledge,
            faqVerification: "pending" as const,
            updatedAt: new Date().toISOString(),
          }
        : undefined,
    };

    updatedProduct.generatedJsonLd = generateProductJsonLd(
      updatedProduct,
      store.settings,
      store.brandProfile
    );
    const auditResult = auditProduct(updatedProduct);
    updatedProduct.aiReadabilityScore = auditResult.score;
    updatedProduct.issues = auditResult.issues;
    updatedProduct.hallucinationRisk = auditResult.hallucinationRisk;

    store.products[idx] = updatedProduct;
    store.llmsTxtContent = generateLlmsTxt(
      store.settings,
      store.products,
      store.brandProfile
    );

    await writeStore(store);

    return NextResponse.json({
      product: updatedProduct,
      llmsTxtContent: store.llmsTxtContent,
      message: `Generated JSON-LD, ${faqs.length} FAQ capsules, and updated /llms.txt for ${updatedProduct.title}.`,
    });
  } catch (err) {
    console.error("[generate-fixes] Error:", err);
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
