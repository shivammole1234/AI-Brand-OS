import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { ensureBrandProfile } from "@/lib/knowledge";
import {
  applyContentEdit,
  applyContentRegeneration,
  generateContentAsset,
} from "@/lib/content/generator";
import { ContentAssetStatus } from "@/lib/types";
import { AllProvidersFailedError, DEFAULT_USER_ERROR_MESSAGE } from "@/lib/ai";

const ALLOWED_STATUSES: ContentAssetStatus[] = [
  "draft",
  "in_review",
  "approved",
  "rejected",
  "archived",
];

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = await readStore();
    const asset = (store.contentAssets || []).find((a) => a.id === id);
    if (!asset) {
      return NextResponse.json({ error: "Content asset not found" }, { status: 404 });
    }
    return NextResponse.json({ asset });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load asset" },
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
    const assets = store.contentAssets || [];
    const idx = assets.findIndex((a) => a.id === id);

    if (idx === -1) {
      return NextResponse.json({ error: "Content asset not found" }, { status: 404 });
    }

    let asset = assets[idx];
    const product = asset.productId
      ? store.products.find((p) => p.id === asset.productId)
      : undefined;

    if (body.title !== undefined || body.body !== undefined) {
      asset = applyContentEdit(
        asset,
        {
          title: typeof body.title === "string" ? body.title : undefined,
          body: typeof body.body === "string" ? body.body : undefined,
        },
        product
      );
    }

    if (typeof body.status === "string" && ALLOWED_STATUSES.includes(body.status as ContentAssetStatus)) {
      const target = body.status as ContentAssetStatus;
      if (target === "approved" && !asset.validation.valid) {
        return NextResponse.json(
          { error: "Resolve validation errors before approving this content." },
          { status: 400 }
        );
      }
      asset = {
        ...asset,
        status: target,
        updatedAt: new Date().toISOString(),
      };
    }

    assets[idx] = asset;
    store.contentAssets = assets;
    await writeStore(store);

    return NextResponse.json({
      asset,
      message: "Content asset updated.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update asset" },
      { status: 500 }
    );
  }
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = await readStore();
    const assets = store.contentAssets || [];
    const idx = assets.findIndex((a) => a.id === id);

    if (idx === -1) {
      return NextResponse.json({ error: "Content asset not found" }, { status: 404 });
    }

    const existing = assets[idx];
    const brandProfile = ensureBrandProfile(store);
    const product = existing.productId
      ? store.products.find((p) => p.id === existing.productId)
      : undefined;

    const fresh = await generateContentAsset({
      type: existing.type,
      title: existing.title,
      product,
      brandProfile,
    });

    const updated = applyContentRegeneration(
      existing,
      fresh.body,
      { provider: fresh.provider, model: fresh.model },
      product
    );

    assets[idx] = updated;
    store.contentAssets = assets;
    await writeStore(store);

    return NextResponse.json({
      asset: updated,
      message:
        existing.status === "approved" || existing.status === "published"
          ? "Regenerated as a new draft version — approved version preserved."
          : "Content regenerated as a new draft.",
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
