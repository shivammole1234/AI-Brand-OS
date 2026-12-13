import { NextRequest, NextResponse } from "next/server";
import { readStore } from "@/lib/db";
import { ensureBrandProfile } from "@/lib/knowledge";
import { buildProductJsonLdResult } from "@/lib/schema/product-jsonld";

export async function GET(
  req: NextRequest,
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
    const faqsVisible = req.nextUrl.searchParams.get("faqsVisible") === "1";

    const result = buildProductJsonLdResult(
      product,
      store.settings,
      brandProfile,
      { faqsVisibleOnPage: faqsVisible }
    );

    return NextResponse.json({
      productId: product.id,
      title: product.title,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to build schema preview" },
      { status: 500 }
    );
  }
}
