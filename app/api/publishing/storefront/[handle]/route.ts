import { NextRequest, NextResponse } from "next/server";
import { readStore } from "@/lib/db";
import { ensureBrandProfile } from "@/lib/knowledge";
import { buildProductJsonLdResult } from "@/lib/schema/product-jsonld";

/**
 * Public read-only storefront endpoint returning ONLY approved, published
 * structured data for a single product handle. Exposes zero tokens or private data.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ handle: string }> }
) {
  const { handle } = await context.params;
  if (!handle || !/^[a-zA-Z0-9_-]{1,160}$/.test(handle)) {
    return NextResponse.json({ error: "Invalid product handle" }, { status: 400 });
  }

  try {
    const store = await readStore();
    if (store.settings.globalSchemaPublishingEnabled === false) {
      return NextResponse.json({ error: "Publishing disabled" }, { status: 404 });
    }

    const product = store.products.find((p) => p.handle === handle);
    if (!product || !product.publishing?.enabled) {
      return NextResponse.json(
        { error: "No published structured data for this product" },
        { status: 404 }
      );
    }

    const brandProfile = ensureBrandProfile(store);
    const result = buildProductJsonLdResult(
      product,
      store.settings,
      brandProfile,
      { faqsVisibleOnPage: Boolean(product.publishing.faqsVisibleOnStorefront) }
    );

    if (!result.validation.valid) {
      return NextResponse.json(
        { error: "Published schema currently failed validation" },
        { status: 422 }
      );
    }

    return new NextResponse(result.jsonLd, {
      status: 200,
      headers: {
        "Content-Type": "application/ld+json; charset=utf-8",
        "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }
}
