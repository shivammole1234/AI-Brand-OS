import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { ensureBrandProfile } from "@/lib/knowledge";
import { generateContentAsset } from "@/lib/content/generator";
import { ContentAssetType } from "@/lib/types";
import { AllProvidersFailedError, DEFAULT_USER_ERROR_MESSAGE } from "@/lib/ai";

const ALLOWED_TYPES: ContentAssetType[] = [
  "product_description",
  "product_summary",
  "product_detailed",
  "product_faq",
  "ingredient_explanation",
  "usage_instructions",
  "product_comparison",
  "brand_overview",
  "brand_about",
  "brand_philosophy",
  "brand_faq",
  "category_intro",
  "educational_article",
  "selection_guide",
  "buying_guide",
  "category_faq",
];

export async function GET(req: NextRequest) {
  try {
    const store = await readStore();
    const assets = store.contentAssets || [];
    const search = (req.nextUrl.searchParams.get("search") || "").trim().toLowerCase();
    const status = (req.nextUrl.searchParams.get("status") || "").trim();
    const type = (req.nextUrl.searchParams.get("type") || "").trim();

    const filtered = assets.filter((a) => {
      if (status && a.status !== status) return false;
      if (type && a.type !== type) return false;
      if (
        search &&
        !a.title.toLowerCase().includes(search) &&
        !(a.productTitle || "").toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });

    return NextResponse.json({
      assets: filtered,
      total: assets.length,
      products: store.products.map((p) => ({
        id: p.id,
        title: p.title,
        vendor: p.vendor || p.keySpecs?.Vendor || "",
      })),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load content assets" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const type = String(body.type || "") as ContentAssetType;
    if (!ALLOWED_TYPES.includes(type)) {
      return NextResponse.json({ error: "Unsupported content type" }, { status: 400 });
    }

    const store = await readStore();
    const brandProfile = ensureBrandProfile(store);
    const product = body.productId
      ? store.products.find((p) => p.id === String(body.productId))
      : undefined;

    if (body.productId && !product) {
      return NextResponse.json({ error: "Associated product not found" }, { status: 404 });
    }

    const asset = await generateContentAsset({
      type,
      title: typeof body.title === "string" ? body.title : undefined,
      product,
      brandProfile,
      customInstructions:
        typeof body.customInstructions === "string"
          ? body.customInstructions.slice(0, 500)
          : undefined,
    });

    store.contentAssets = [asset, ...(store.contentAssets || [])];
    await writeStore(store);

    return NextResponse.json({
      asset,
      message: "Generated draft content asset grounded in verified facts.",
    });
  } catch (err) {
    if (err instanceof AllProvidersFailedError) {
      return NextResponse.json({ error: DEFAULT_USER_ERROR_MESSAGE }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : DEFAULT_USER_ERROR_MESSAGE },
      { status: 500 }
    );
  }
}
