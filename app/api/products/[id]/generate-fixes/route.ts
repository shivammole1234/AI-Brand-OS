import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { auditProduct, generateLlmsTxt, generateProductJsonLd } from "@/lib/audit";
import { generateFaqsWithGemini } from "@/lib/gemini";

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
    };

    updatedProduct.generatedJsonLd = generateProductJsonLd(updatedProduct, store.settings);
    const auditResult = auditProduct(updatedProduct);
    updatedProduct.aiReadabilityScore = auditResult.score;
    updatedProduct.issues = auditResult.issues;
    updatedProduct.hallucinationRisk = auditResult.hallucinationRisk;

    store.products[idx] = updatedProduct;
    store.llmsTxtContent = generateLlmsTxt(store.settings, store.products);

    await writeStore(store);

    return NextResponse.json({
      product: updatedProduct,
      llmsTxtContent: store.llmsTxtContent,
      message: `Generated JSON-LD, ${faqs.length} FAQ capsules, and updated /llms.txt for ${updatedProduct.title}.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate fixes" },
      { status: 500 }
    );
  }
}
