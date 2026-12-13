import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { ensureBrandProfile } from "@/lib/knowledge";
import { buildProductJsonLdResult } from "@/lib/schema/product-jsonld";
import { checkStorefrontDuplicateSchema } from "@/lib/schema/duplicate-check";
import { setProductSchemaPublishingOnShopify } from "@/lib/shopify";

export async function GET() {
  try {
    const store = await readStore();
    const brandProfile = ensureBrandProfile(store);
    const globalEnabled = Boolean(store.settings.globalSchemaPublishingEnabled);

    const items = store.products.map((product) => {
      const approved = product.knowledge?.approvedForDistribution === true;
      const faqsVisible = Boolean(product.publishing?.faqsVisibleOnStorefront);
      const preview = buildProductJsonLdResult(
        product,
        store.settings,
        brandProfile,
        { faqsVisibleOnPage: faqsVisible }
      );
      const pub = product.publishing || {
        enabled: false,
        status: approved ? ("disabled" as const) : ("pending_approval" as const),
        lastPublishedAt: null,
        lastError: null,
        duplicateSchemaDetected: false,
        duplicateSchemaNotes: [],
        faqsVisibleOnStorefront: false,
      };
      return {
        id: product.id,
        handle: product.handle,
        title: product.title,
        vendor: product.vendor || product.keySpecs?.Vendor || "",
        price: product.price,
        approvedForDistribution: approved,
        valid: preview.validation.valid,
        structuralErrorsCount: preview.validation.structuralErrors.length,
        richResultWarningsCount: preview.validation.richResultWarnings.length,
        schemaTypes: preview.schemaTypes,
        publishing: pub,
      };
    });

    const summary = {
      globalEnabled,
      totalEligibleProducts: items.filter((i) => i.approvedForDistribution).length,
      totalProducts: items.length,
      enabledCount: items.filter((i) => i.publishing.enabled).length,
      publishedCount: items.filter((i) => i.publishing.status === "published").length,
      requiringApprovalCount: items.filter((i) => !i.approvedForDistribution).length,
      validationErrorsCount: items.filter((i) => !i.valid).length,
      duplicateWarningsCount: items.filter((i) => i.publishing.duplicateSchemaDetected).length,
      lastPublishedAt:
        items
          .map((i) => i.publishing.lastPublishedAt)
          .filter(Boolean)
          .sort()
          .pop() || null,
    };

    return NextResponse.json({ summary, items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load publishing status" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || "");
    const store = await readStore();
    const brandProfile = ensureBrandProfile(store);

    if (action === "toggle_global") {
      const enabled = Boolean(body.enabled);
      store.settings.globalSchemaPublishingEnabled = enabled;
      await writeStore(store);
      return NextResponse.json({
        success: true,
        globalEnabled: enabled,
        message: enabled
          ? "Global storefront structured data publishing enabled."
          : "Global storefront structured data publishing disabled.",
      });
    }

    const productId = String(body.productId || "");
    const idx = store.products.findIndex((p) => p.id === productId);
    if (idx === -1) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const product = store.products[idx];
    const currentPub = product.publishing || {
      enabled: false,
      status: "disabled" as const,
      lastPublishedAt: null,
      lastError: null,
      duplicateSchemaDetected: false,
      duplicateSchemaNotes: [],
      faqsVisibleOnStorefront: false,
    };

    if (action === "check_duplicates") {
      const url =
        product.canonicalUrl ||
        `https://${store.settings.shopifyDomain}/products/${product.handle}`;
      const report = await checkStorefrontDuplicateSchema(url, product.price);
      store.products[idx] = {
        ...product,
        publishing: {
          ...currentPub,
          duplicateSchemaDetected: report.duplicateSchemaDetected,
          duplicateSchemaNotes: report.notes,
        },
      };
      await writeStore(store);
      return NextResponse.json({ success: true, report });
    }

    if (action === "disable_product") {
      const result = await setProductSchemaPublishingOnShopify(product, false);
      store.products[idx] = {
        ...product,
        publishing: {
          ...currentPub,
          enabled: false,
          status: result.success ? "disabled" : "error",
          lastError: result.success ? null : result.message,
        },
      };
      await writeStore(store);
      return NextResponse.json({
        success: result.success,
        message: result.message,
        publishing: store.products[idx].publishing,
      });
    }

    if (action === "publish_product") {
      if (store.settings.globalSchemaPublishingEnabled === false) {
        return NextResponse.json(
          { error: "Global publishing is currently disabled." },
          { status: 400 }
        );
      }

      const faqsVisible = Boolean(body.faqsVisibleOnStorefront);
      const build = buildProductJsonLdResult(
        product,
        store.settings,
        brandProfile,
        { faqsVisibleOnPage: faqsVisible }
      );

      if (!build.validation.valid) {
        store.products[idx] = {
          ...product,
          publishing: {
            ...currentPub,
            enabled: false,
            status: "error",
            lastError: build.validation.structuralErrors
              .map((e) => e.message)
              .join("; "),
          },
        };
        await writeStore(store);
        return NextResponse.json(
          {
            error: "Cannot publish schema with structural errors.",
            validation: build.validation,
          },
          { status: 400 }
        );
      }

      // Only push FAQs to storefront metafield when explicitly approved & verified
      const approvedFaqs =
        product.knowledge?.approvedForDistribution === true &&
        product.knowledge?.faqVerification === "verified" &&
        faqsVisible
          ? product.faqs
          : [];

      const pushResult = await setProductSchemaPublishingOnShopify(
        product,
        true,
        build.jsonLd,
        approvedFaqs
      );

      store.products[idx] = {
        ...product,
        generatedJsonLd: build.jsonLd,
        shopifyPushStatus: pushResult.success ? "synced" : "failed",
        lastPushedAt: pushResult.success ? pushResult.pushedAt : product.lastPushedAt,
        publishing: {
          ...currentPub,
          enabled: pushResult.success,
          status: pushResult.success ? "published" : "error",
          lastPublishedAt: pushResult.success
            ? pushResult.pushedAt
            : currentPub.lastPublishedAt,
          lastError: pushResult.success ? null : pushResult.message,
          faqsVisibleOnStorefront: faqsVisible && approvedFaqs.length > 0,
        },
      };

      await writeStore(store);
      return NextResponse.json({
        success: pushResult.success,
        message: pushResult.message,
        publishing: store.products[idx].publishing,
        validation: build.validation,
      });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Publishing action failed" },
      { status: 500 }
    );
  }
}
