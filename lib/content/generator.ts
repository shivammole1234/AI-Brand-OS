import crypto from "crypto";
import { routeAIRequest } from "../ai";
import {
  BrandProfile,
  ContentAsset,
  ContentAssetStatus,
  ContentAssetType,
  ContentCategory,
  ProductRecord,
} from "../types";
import { validateContentAsset } from "./validator";

export function inferCategory(type: ContentAssetType): ContentCategory {
  if (
    type.startsWith("brand_") ||
    type === "category_intro"
  ) {
    return "brand";
  }
  if (
    type === "educational_article" ||
    type === "selection_guide" ||
    type === "buying_guide" ||
    type === "category_faq"
  ) {
    return "discovery";
  }
  return "product";
}

export function extractVerifiedContext(
  product: ProductRecord | undefined,
  brandProfile: BrandProfile
): {
  contextLines: string[];
  sourceFactFields: string[];
  missingFacts: string[];
  sourceProductIds: string[];
} {
  const contextLines: string[] = [];
  const sourceFactFields: string[] = [];
  const missingFacts: string[] = [];
  const sourceProductIds: string[] = [];

  if (brandProfile.officialName) {
    contextLines.push(`Official Brand: ${brandProfile.officialName}`);
    sourceFactFields.push("brandProfile.officialName");
  }
  if (brandProfile.description) {
    contextLines.push(`Brand Description: ${brandProfile.description}`);
    sourceFactFields.push("brandProfile.description");
  }
  if (brandProfile.industry) {
    contextLines.push(`Industry: ${brandProfile.industry}`);
    sourceFactFields.push("brandProfile.industry");
  }

  if (product) {
    sourceProductIds.push(product.id);
    const k = product.knowledge;

    // Only include VERIFIED facts — strictly exclude pending, rejected, unknown, or AI drafts
    if (k?.title.status === "verified" && k.title.value) {
      contextLines.push(`Product Title: ${k.title.value}`);
      sourceFactFields.push("product.title");
    }
    if (k?.description.status === "verified" && k.description.value) {
      contextLines.push(`Verified Description: ${k.description.value}`);
      sourceFactFields.push("product.description");
    } else {
      missingFacts.push("Verified product description");
    }
    if (k?.price.status === "verified" && k.price.value > 0) {
      contextLines.push(`Price: ₹${k.price.value} ${k.currency.value || "INR"}`);
      sourceFactFields.push("product.price");
    }
    if (k?.sku.status === "verified" && k.sku.value) {
      contextLines.push(`SKU: ${k.sku.value}`);
      sourceFactFields.push("product.sku");
    }
    if (k?.ingredients.status === "verified" && k.ingredients.value.length > 0) {
      contextLines.push(`Verified Ingredients: ${k.ingredients.value.join(", ")}`);
      sourceFactFields.push("product.ingredients");
    } else {
      missingFacts.push("Verified ingredients list");
    }
    if (k?.benefits.status === "verified" && k.benefits.value.length > 0) {
      contextLines.push(`Verified Benefits: ${k.benefits.value.join(", ")}`);
      sourceFactFields.push("product.benefits");
    } else {
      missingFacts.push("Verified benefits");
    }
    if (k?.usageInstructions.status === "verified" && k.usageInstructions.value) {
      contextLines.push(`Verified Usage Instructions: ${k.usageInstructions.value}`);
      sourceFactFields.push("product.usageInstructions");
    } else {
      missingFacts.push("Verified usage instructions");
    }
    if (k?.certifications.status === "verified" && k.certifications.value.length > 0) {
      contextLines.push(`Verified Certifications: ${k.certifications.value.join(", ")}`);
      sourceFactFields.push("product.certifications");
    }
    if (k?.claims?.length) {
      const verifiedClaims = k.claims.filter(
        (c) => c.status === "verified" && c.sourceType !== "ai_generated"
      );
      if (verifiedClaims.length > 0) {
        contextLines.push(
          `Verified Claims: ${verifiedClaims.map((c) => c.statement).join(" | ")}`
        );
        sourceFactFields.push("product.claims");
      }
    }
  }

  return { contextLines, sourceFactFields, missingFacts, sourceProductIds };
}

export async function generateContentAsset(params: {
  type: ContentAssetType;
  title?: string;
  product?: ProductRecord;
  brandProfile: BrandProfile;
  customInstructions?: string;
  useAiFn?: typeof routeAIRequest;
}): Promise<ContentAsset> {
  const now = new Date().toISOString();
  const category = inferCategory(params.type);
  const ctx = extractVerifiedContext(params.product, params.brandProfile);
  const runAi = params.useAiFn || routeAIRequest;

  const defaultTitle = params.product
    ? `${params.product.title} — ${params.type.replace(/_/g, " ")}`
    : `${params.brandProfile.officialName} — ${params.type.replace(/_/g, " ")}`;
  const assetTitle = params.title?.trim() || defaultTitle;

  const prompt = [
    `Write concise, honest, AI-friendly e-commerce content of type "${params.type}".`,
    `STRICT RULES:`,
    `- Use ONLY the verified facts provided below.`,
    `- Do NOT invent ingredients, certifications, clinical results, guarantees, medical cures, prices, or policies.`,
    `- If a detail is missing, omit it or note neutrally that it should be confirmed by the merchant.`,
    `- Do NOT include internal field names or source metadata.`,
    params.customInstructions ? `Additional note: ${params.customInstructions}` : "",
    ``,
    `Verified Context:`,
    ctx.contextLines.join("\n") || "(No verified product facts provided yet.)",
    ctx.missingFacts.length > 0
      ? `\nMissing Facts (DO NOT INVENT): ${ctx.missingFacts.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const aiRes = await runAi({
    prompt,
    systemInstruction:
      "You are a factual D2C ecommerce writer. Never fabricate unverified facts, medical/efficacy claims, or certifications.",
  });

  const body = aiRes.text.trim();
  const validation = validateContentAsset({
    body,
    sourceFactFields: ctx.sourceFactFields,
    missingFacts: ctx.missingFacts,
    product: params.product,
  });

  return {
    id: `cnt_${crypto.randomUUID().slice(0, 8)}`,
    title: assetTitle,
    category,
    type: params.type,
    status: "draft", // Always starts as draft — NEVER auto-approved
    productId: params.product?.id,
    productTitle: params.product?.title,
    body,
    generatedBody: body,
    sourceProductIds: ctx.sourceProductIds,
    sourceFactFields: ctx.sourceFactFields,
    missingFacts: ctx.missingFacts,
    provider: aiRes.provider,
    model: aiRes.model,
    validation,
    versions: [
      {
        version: 1,
        title: assetTitle,
        body,
        status: "draft",
        createdAt: now,
        createdBy: "ai",
        provider: aiRes.provider,
        model: aiRes.model,
        note: "Initial AI draft",
      },
    ],
    shopifyField:
      params.type === "product_description" || params.type === "product_summary"
        ? "descriptionHtml"
        : params.type === "product_faq"
        ? "faq_capsules"
        : null,
    publishedAt: null,
    publishedContent: null,
    lastPublishError: null,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Editing an approved or published asset invalidates approval back to draft.
 */
export function applyContentEdit(
  asset: ContentAsset,
  updates: { title?: string; body?: string },
  product?: ProductRecord
): ContentAsset {
  const now = new Date().toISOString();
  const nextTitle = updates.title?.trim() || asset.title;
  const nextBody = updates.body !== undefined ? updates.body : asset.body;
  const contentChanged = nextBody !== asset.body || nextTitle !== asset.title;
  const nextStatus: ContentAssetStatus =
    contentChanged && (asset.status === "approved" || asset.status === "published")
      ? "draft"
      : asset.status;

  const validation = validateContentAsset({
    body: nextBody,
    sourceFactFields: asset.sourceFactFields,
    missingFacts: asset.missingFacts,
    product,
  });

  const nextVersionNum = (asset.versions[asset.versions.length - 1]?.version || 0) + 1;
  return {
    ...asset,
    title: nextTitle,
    body: nextBody,
    status: nextStatus,
    validation,
    versions: contentChanged
      ? [
          ...asset.versions,
          {
            version: nextVersionNum,
            title: nextTitle,
            body: nextBody,
            status: nextStatus,
            createdAt: now,
            createdBy: "merchant",
            note:
              asset.status === "approved" || asset.status === "published"
                ? "Edited after approval — requires re-approval"
                : "Merchant edit",
          },
        ]
      : asset.versions,
    updatedAt: now,
  };
}

/**
 * Regenerating appends a new draft version WITHOUT silently overwriting an
 * approved or published version.
 */
export function applyContentRegeneration(
  asset: ContentAsset,
  newBody: string,
  meta: { provider?: string; model?: string },
  product?: ProductRecord
): ContentAsset {
  const now = new Date().toISOString();
  const isProtected = asset.status === "approved" || asset.status === "published";
  const nextVersionNum = (asset.versions[asset.versions.length - 1]?.version || 0) + 1;

  const validation = validateContentAsset({
    body: isProtected ? asset.body : newBody,
    sourceFactFields: asset.sourceFactFields,
    missingFacts: asset.missingFacts,
    product,
  });

  return {
    ...asset,
    // Keep approved/published body intact; store new draft in versions + generatedBody
    body: isProtected ? asset.body : newBody,
    generatedBody: newBody,
    status: isProtected ? asset.status : "draft",
    provider: meta.provider,
    model: meta.model,
    validation,
    versions: [
      ...asset.versions,
      {
        version: nextVersionNum,
        title: asset.title,
        body: newBody,
        status: "draft",
        createdAt: now,
        createdBy: "ai",
        provider: meta.provider,
        model: meta.model,
        note: isProtected
          ? "Regenerated draft (previous approved version preserved)"
          : "Regenerated AI draft",
      },
    ],
    updatedAt: now,
  };
}

export function canPublishContentAsset(asset: ContentAsset): {
  allowed: boolean;
  reason?: string;
} {
  if (asset.status === "rejected") {
    return { allowed: false, reason: "Rejected content cannot be published." };
  }
  if (asset.status !== "approved" && asset.status !== "published") {
    return {
      allowed: false,
      reason: "Only explicitly approved content can be published.",
    };
  }
  if (!asset.validation.valid) {
    return {
      allowed: false,
      reason: "Content has validation errors that must be resolved before publishing.",
    };
  }
  return { allowed: true };
}
