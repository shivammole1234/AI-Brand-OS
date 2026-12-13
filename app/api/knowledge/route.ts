import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import {
  buildProductKnowledgeFromRecord,
  computeKnowledgeSummary,
  ensureBrandProfile,
  evaluateProductCompleteness,
} from "@/lib/knowledge";

export async function GET() {
  try {
    const store = await readStore();
    const brandProfile = ensureBrandProfile(store);
    const summary = computeKnowledgeSummary(store);

    const products = store.products.map((product) => {
      const knowledge =
        product.knowledge ||
        buildProductKnowledgeFromRecord(product, brandProfile, store.settings);
      const completeness = evaluateProductCompleteness(
        { ...product, knowledge },
        brandProfile,
        store.settings
      );
      return {
        id: product.id,
        title: product.title,
        vendor: product.vendor || product.keySpecs?.Vendor || "",
        category: product.category,
        sku: product.sku,
        price: product.price,
        inStock: product.inStock,
        imageUrl: product.imageUrl,
        variantsCount: product.variants?.length || 1,
        faqsCount: product.faqs?.length || 0,
        faqVerification: knowledge.faqVerification,
        completeness,
        updatedAt: knowledge.updatedAt,
      };
    });

    return NextResponse.json({
      brandProfile,
      summary,
      products,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load brand knowledge" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const store = await readStore();
    const current = ensureBrandProfile(store);
    const now = new Date().toISOString();

    const updated = {
      ...current,
      officialName:
        typeof body.officialName === "string"
          ? body.officialName.trim()
          : current.officialName,
      description:
        typeof body.description === "string"
          ? body.description.trim()
          : current.description,
      websiteUrl:
        typeof body.websiteUrl === "string"
          ? body.websiteUrl.trim()
          : current.websiteUrl,
      logoUrl:
        typeof body.logoUrl === "string" ? body.logoUrl.trim() : current.logoUrl,
      industry:
        typeof body.industry === "string" ? body.industry.trim() : current.industry,
      productCategories: Array.isArray(body.productCategories)
        ? body.productCategories
            .map((c: unknown) => String(c).trim())
            .filter(Boolean)
        : current.productCategories,
      contactEmail:
        typeof body.contactEmail === "string"
          ? body.contactEmail.trim()
          : current.contactEmail,
      contactPhone:
        typeof body.contactPhone === "string"
          ? body.contactPhone.trim()
          : current.contactPhone,
      supportUrl:
        typeof body.supportUrl === "string"
          ? body.supportUrl.trim()
          : current.supportUrl,
      socialLinks:
        body.socialLinks && typeof body.socialLinks === "object"
          ? {
              instagram: String(body.socialLinks.instagram || "").trim(),
              facebook: String(body.socialLinks.facebook || "").trim(),
              youtube: String(body.socialLinks.youtube || "").trim(),
              twitter: String(body.socialLinks.twitter || "").trim(),
              linkedin: String(body.socialLinks.linkedin || "").trim(),
            }
          : current.socialLinks,
      shippingPolicyUrl:
        typeof body.shippingPolicyUrl === "string"
          ? body.shippingPolicyUrl.trim()
          : current.shippingPolicyUrl,
      returnPolicyUrl:
        typeof body.returnPolicyUrl === "string"
          ? body.returnPolicyUrl.trim()
          : current.returnPolicyUrl,
      updatedAt: now,
    };

    store.brandProfile = updated;
    await writeStore(store);

    return NextResponse.json({
      brandProfile: updated,
      summary: computeKnowledgeSummary(store),
      message: "Brand profile saved.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save brand profile" },
      { status: 500 }
    );
  }
}
