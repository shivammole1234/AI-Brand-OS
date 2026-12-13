import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import {
  buildProductKnowledgeFromRecord,
  ensureBrandProfile,
  evaluateProductCompleteness,
} from "@/lib/knowledge";
import { generateLlmsTxt, generateProductJsonLd } from "@/lib/audit";
import { KnowledgeStatus, ProductClaim } from "@/lib/types";

const ALLOWED_STATUSES: KnowledgeStatus[] = [
  "verified",
  "pending",
  "rejected",
  "unknown",
];

function validStatus(input: unknown, fallback: KnowledgeStatus): KnowledgeStatus {
  return typeof input === "string" && ALLOWED_STATUSES.includes(input as KnowledgeStatus)
    ? (input as KnowledgeStatus)
    : fallback;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = await readStore();
    const product = store.products.find((p) => p.id === id);

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const brandProfile = ensureBrandProfile(store);
    const knowledge =
      product.knowledge ||
      buildProductKnowledgeFromRecord(product, brandProfile, store.settings);
    const completeness = evaluateProductCompleteness(
      { ...product, knowledge },
      brandProfile,
      store.settings
    );

    return NextResponse.json({
      product: {
        id: product.id,
        shopifyId: product.shopifyId,
        handle: product.handle,
        title: product.title,
        vendor: product.vendor || product.keySpecs?.Vendor || "",
        category: product.category,
        sku: product.sku,
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        inStock: product.inStock,
        inventoryQty: product.inventoryQty,
        imageUrl: product.imageUrl,
        variants: product.variants || [],
        faqs: product.faqs || [],
        schemaStatus: product.schemaStatus,
        shopifyPushStatus: product.shopifyPushStatus,
      },
      knowledge,
      completeness,
      brandProfile,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load product knowledge" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const store = await readStore();
    const idx = store.products.findIndex((p) => p.id === id);

    if (idx === -1) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const brandProfile = ensureBrandProfile(store);
    const product = store.products[idx];
    const current =
      product.knowledge ||
      buildProductKnowledgeFromRecord(product, brandProfile, store.settings);
    const now = new Date().toISOString();

    const updatedKnowledge = { ...current, updatedAt: now };

    if (body.gtin !== undefined) {
      const val = String(body.gtin.value ?? "").trim();
      updatedKnowledge.gtin = {
        value: val,
        source: "Merchant Dashboard",
        sourceType: "merchant_input",
        status: val ? validStatus(body.gtin.status, "pending") : "unknown",
        updatedAt: now,
      };
    }

    if (body.ingredients !== undefined) {
      const arr = Array.isArray(body.ingredients.value)
        ? body.ingredients.value.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      updatedKnowledge.ingredients = {
        value: arr,
        source: "Merchant Dashboard",
        sourceType: "merchant_input",
        status: arr.length > 0 ? validStatus(body.ingredients.status, "pending") : "unknown",
        updatedAt: now,
      };
    }

    if (body.benefits !== undefined) {
      const arr = Array.isArray(body.benefits.value)
        ? body.benefits.value.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      updatedKnowledge.benefits = {
        value: arr,
        source: "Merchant Dashboard",
        sourceType: "merchant_input",
        status: arr.length > 0 ? validStatus(body.benefits.status, "pending") : "unknown",
        updatedAt: now,
      };
    }

    if (body.intendedUsage !== undefined) {
      const val = String(body.intendedUsage.value ?? "").trim();
      updatedKnowledge.intendedUsage = {
        value: val,
        source: "Merchant Dashboard",
        sourceType: "merchant_input",
        status: val ? validStatus(body.intendedUsage.status, "pending") : "unknown",
        updatedAt: now,
      };
    }

    if (body.usageInstructions !== undefined) {
      const val = String(body.usageInstructions.value ?? "").trim();
      updatedKnowledge.usageInstructions = {
        value: val,
        source: "Merchant Dashboard",
        sourceType: "merchant_input",
        status: val ? validStatus(body.usageInstructions.status, "pending") : "unknown",
        updatedAt: now,
      };
    }

    if (body.certifications !== undefined) {
      const arr = Array.isArray(body.certifications.value)
        ? body.certifications.value.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      updatedKnowledge.certifications = {
        value: arr,
        source: "Merchant Dashboard",
        sourceType: "merchant_input",
        status: arr.length > 0 ? validStatus(body.certifications.status, "pending") : "unknown",
        updatedAt: now,
      };
    }

    if (body.evidenceNote !== undefined) {
      const val = String(body.evidenceNote.value ?? "").trim();
      updatedKnowledge.evidenceNote = {
        value: val,
        source: "Merchant Dashboard",
        sourceType: "merchant_input",
        status: val ? validStatus(body.evidenceNote.status, "pending") : "unknown",
        updatedAt: now,
      };
    }

    if (body.shippingInfo !== undefined) {
      const val = String(body.shippingInfo.value ?? "").trim();
      updatedKnowledge.shippingInfo = {
        value: val,
        source: "Merchant Dashboard",
        sourceType: "merchant_input",
        status: val ? validStatus(body.shippingInfo.status, "pending") : "unknown",
        updatedAt: now,
      };
    }

    if (body.returnInfo !== undefined) {
      const val = String(body.returnInfo.value ?? "").trim();
      updatedKnowledge.returnInfo = {
        value: val,
        source: "Merchant Dashboard",
        sourceType: "merchant_input",
        status: val ? validStatus(body.returnInfo.status, "pending") : "unknown",
        updatedAt: now,
      };
    }

    if (body.faqVerification !== undefined) {
      updatedKnowledge.faqVerification = validStatus(
        body.faqVerification,
        current.faqVerification
      );
    }

    if (Array.isArray(body.claims)) {
      updatedKnowledge.claims = body.claims
        .filter((c: unknown) => c && typeof c === "object")
        .map((c: Record<string, unknown>, i: number): ProductClaim => {
          const statement = String(c.statement ?? "").trim();
          const evidence = String(c.evidence ?? "").trim();
          const sourceType =
            c.sourceType === "ai_generated" ? "ai_generated" : "merchant_input";
          return {
            id: typeof c.id === "string" && c.id ? c.id : `clm_${Date.now()}_${i}`,
            statement,
            evidence,
            sourceType,
            status: statement ? validStatus(c.status, "pending") : "unknown",
            updatedAt: now,
          };
        })
        .filter((c: ProductClaim) => c.statement.length > 0);
    }

    if (typeof body.approvedForDistribution === "boolean") {
      updatedKnowledge.approvedForDistribution = body.approvedForDistribution;
      updatedKnowledge.approvedAt = body.approvedForDistribution ? now : null;
    }

    if (Array.isArray(body.faqs)) {
      store.products[idx] = {
        ...store.products[idx],
        faqs: body.faqs
          .filter(
            (f: unknown) =>
              f && typeof f === "object" && "question" in f && "answer" in f
          )
          .map((f: Record<string, unknown>) => ({
            question: String(f.question || "").trim(),
            answer: String(f.answer || "").trim(),
          }))
          .filter((f: { question: string; answer: string }) => f.question && f.answer),
      };
    }

    const updatedProduct = {
      ...store.products[idx],
      gtin: updatedKnowledge.gtin.value || product.gtin,
      knowledge: updatedKnowledge,
    };

    // Recompute approval-gated JSON-LD & /llms.txt whenever review state changes
    if (updatedProduct.generatedJsonLd || updatedKnowledge.approvedForDistribution) {
      updatedProduct.generatedJsonLd = generateProductJsonLd(
        updatedProduct,
        store.settings,
        brandProfile
      );
    }

    store.products[idx] = updatedProduct;
    store.llmsTxtContent = generateLlmsTxt(
      store.settings,
      store.products,
      brandProfile
    );

    await writeStore(store);

    const completeness = evaluateProductCompleteness(
      store.products[idx],
      brandProfile,
      store.settings
    );

    return NextResponse.json({
      knowledge: updatedKnowledge,
      completeness,
      message: "Product knowledge updated.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update product knowledge" },
      { status: 500 }
    );
  }
}
