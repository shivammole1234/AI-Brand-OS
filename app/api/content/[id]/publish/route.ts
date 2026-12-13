import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { canPublishContentAsset } from "@/lib/content/generator";
import { updateShopifyProductDescription } from "@/lib/shopify";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const action = body.action === "unpublish" ? "unpublish" : "publish";

    const store = await readStore();
    const assets = store.contentAssets || [];
    const idx = assets.findIndex((a) => a.id === id);

    if (idx === -1) {
      return NextResponse.json({ error: "Content asset not found" }, { status: 404 });
    }

    const asset = assets[idx];

    if (action === "unpublish") {
      assets[idx] = {
        ...asset,
        status: asset.status === "published" ? "approved" : asset.status,
        publishedAt: null,
        updatedAt: new Date().toISOString(),
      };
      store.contentAssets = assets;
      await writeStore(store);
      return NextResponse.json({
        asset: assets[idx],
        message: "Content asset marked unpublished locally.",
      });
    }

    const check = canPublishContentAsset(asset);
    if (!check.allowed) {
      return NextResponse.json({ error: check.reason }, { status: 400 });
    }

    if (asset.shopifyField !== "descriptionHtml" || !asset.productId) {
      return NextResponse.json(
        {
          error:
            "Direct Shopify publishing is currently supported for approved product descriptions/summaries only. FAQs use the existing AI Brand OS Theme App Extension block in /publishing.",
        },
        { status: 400 }
      );
    }

    const product = store.products.find((p) => p.id === asset.productId);
    if (!product) {
      return NextResponse.json(
        { error: "Associated Shopify product not found" },
        { status: 404 }
      );
    }

    // Wrap plain text paragraphs safely in <p> HTML
    const descriptionHtml = asset.body
      .split(/\n{2,}/)
      .map((para) => `<p>${para.trim().replace(/\n/g, "<br/>")}</p>`)
      .join("\n");

    const pushResult = await updateShopifyProductDescription(
      product,
      descriptionHtml
    );

    if (!pushResult.success) {
      // Preserve approved content intact on Shopify API error
      assets[idx] = {
        ...asset,
        lastPublishError: pushResult.message,
        updatedAt: new Date().toISOString(),
      };
      store.contentAssets = assets;
      await writeStore(store);
      return NextResponse.json(
        {
          asset: assets[idx],
          error: `Shopify publish failed (approved content preserved): ${pushResult.message}`,
        },
        { status: 502 }
      );
    }

    assets[idx] = {
      ...asset,
      status: "published",
      publishedAt: pushResult.pushedAt,
      publishedContent: asset.body,
      lastPublishError: null,
      updatedAt: pushResult.pushedAt,
    };
    store.contentAssets = assets;
    await writeStore(store);

    return NextResponse.json({
      asset: assets[idx],
      message: pushResult.message,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Publishing failed" },
      { status: 500 }
    );
  }
}
