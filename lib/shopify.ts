import {
  AttributedOrder,
  BrandProfile,
  BrandSettings,
  FAQItem,
  ProductRecord,
  ProductVariant,
} from "./types";
import { auditProduct, generateLlmsTxt, generateProductJsonLd } from "./audit";
import {
  buildDefaultBrandProfile,
  buildProductKnowledgeFromRecord,
} from "./knowledge";

const SHOPIFY_API_VERSION = "2025-01";

function getShopifyConfig() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN?.trim();
  const token = process.env.SHOPIFY_ADMIN_TOKEN?.trim();
  if (!domain || !token) {
    throw new Error(
      "Missing SHOPIFY_STORE_DOMAIN or SHOPIFY_ADMIN_TOKEN in .env.local"
    );
  }
  return { domain, token };
}

async function shopifyGraphQL<T>(
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const { domain, token } = getShopifyConfig();
  const endpoint = `https://${domain}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": token,
    },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Shopify GraphQL HTTP ${res.status}: ${body.slice(0, 300)}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(
      `Shopify GraphQL error: ${json.errors
        .map((e: { message: string }) => e.message)
        .join("; ")}`
    );
  }

  return json.data as T;
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface LiveShopSyncResult {
  settingsPatch: Partial<BrandSettings>;
  products: ProductRecord[];
  orders: AttributedOrder[];
  llmsTxtContent: string;
  shopName: string;
  productCount: number;
  orderCount: number;
  syncedAt: string;
}

export async function fetchLiveShopifyCatalog(
  currentSettings: BrandSettings,
  existingProducts: ProductRecord[] = [],
  existingBrandProfile?: BrandProfile
): Promise<LiveShopSyncResult> {
  const syncedAt = new Date().toISOString();

  // 1. Fetch Shop Metadata
  const shopData = await shopifyGraphQL<{
    shop: {
      name: string;
      myshopifyDomain: string;
      primaryDomain?: { url: string; host: string };
      currencyCode: string;
      contactEmail?: string;
      description?: string;
    };
  }>(`{
    shop {
      name
      myshopifyDomain
      primaryDomain { url host }
      currencyCode
      contactEmail
      description
    }
  }`);

  const shop = shopData.shop;
  const hasRefundPolicy = false;
  const currency = shop.currencyCode === "INR" ? "INR" : currentSettings.currency;

  const settingsPatch: Partial<BrandSettings> = {
    brandName: shop.name,
    tagline:
      shop.description?.trim() ||
      `Official online store of ${shop.name} (${shop.primaryDomain?.host || shop.myshopifyDomain}).`,
    storefrontUrl:
      shop.primaryDomain?.url || `https://${shop.myshopifyDomain}`,
    shopifyDomain: shop.myshopifyDomain,
    currency: currency as "INR",
    supportEmail: shop.contactEmail || currentSettings.supportEmail,
    lastShopifySync: syncedAt,
    shopifyConnected: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };

  const mergedSettings: BrandSettings = { ...currentSettings, ...settingsPatch };

  // 2. Fetch Live Products (first 50)
  const productData = await shopifyGraphQL<{
    products: {
      edges: Array<{
        node: {
          id: string;
          handle: string;
          title: string;
          productType: string;
          vendor: string;
          status: string;
          tags: string[];
          description: string;
          descriptionHtml: string;
          totalInventory: number;
          featuredImage?: { url: string } | null;
          variants: {
            edges: Array<{
              node: {
                id: string;
                title?: string;
                sku: string | null;
                barcode?: string | null;
                price: string;
                compareAtPrice: string | null;
                inventoryQuantity: number | null;
                inventoryPolicy?: string | null;
                inventoryItem?: {
                  id: string;
                  tracked: boolean;
                } | null;
              };
            }>;
          };
          metafields: {
            edges: Array<{
              node: {
                namespace: string;
                key: string;
                value: string;
              };
            }>;
          };
        };
      }>;
    };
  }>(`{
    products(first: 50) {
      edges {
        node {
          id
          handle
          title
          productType
          vendor
          status
          tags
          description
          descriptionHtml
          totalInventory
          featuredImage { url }
          variants(first: 25) {
            edges {
              node {
                id
                title
                sku
                barcode
                price
                compareAtPrice
                inventoryQuantity
                inventoryPolicy
                inventoryItem {
                  id
                  tracked
                }
              }
            }
          }
          metafields(first: 10, namespace: "ai_brand_os") {
            edges {
              node {
                namespace
                key
                value
              }
            }
          }
        }
      }
    }
  }`);

  const existingByShopifyId = new Map(
    existingProducts.map((p) => [p.shopifyId, p])
  );
  const storefrontBase = (
    mergedSettings.storefrontUrl || `https://${mergedSettings.shopifyDomain}`
  ).replace(/\/$/, "");

  const products: ProductRecord[] = productData.products.edges.map(({ node }) => {
    const prev = existingByShopifyId.get(node.id);
    const variants: ProductVariant[] = node.variants.edges.map(({ node: v }) => {
      const tracked =
        typeof v.inventoryItem?.tracked === "boolean"
          ? v.inventoryItem.tracked
          : null;
      const qty =
        typeof v.inventoryQuantity === "number" ? v.inventoryQuantity : null;
      const inStock =
        tracked === false ? null : qty === null ? null : qty > 0;
      return {
        id: v.id,
        title: v.title || "Default Title",
        sku: v.sku || "",
        price: Math.round(parseFloat(v.price) || 0),
        compareAtPrice: v.compareAtPrice
          ? Math.round(parseFloat(v.compareAtPrice) || 0)
          : undefined,
        barcode: v.barcode || undefined,
        inventoryQty: qty,
        inStock,
        inventoryItemId: v.inventoryItem?.id || undefined,
        inventoryTracked: tracked,
        inventoryPolicy: v.inventoryPolicy || undefined,
        inventorySyncedAt: syncedAt,
      };
    });
    const firstVariant = variants[0];
    const price = firstVariant ? firstVariant.price : 0;
    const compareAtPrice = firstVariant?.compareAtPrice;
    const gtin = variants.find((v) => v.barcode)?.barcode;

    const schemaMeta = node.metafields.edges.find(
      (e) => e.node.key === "json_ld_schema"
    )?.node.value;
    const faqMeta = node.metafields.edges.find(
      (e) => e.node.key === "faq_capsules"
    )?.node.value;

    let faqs: FAQItem[] = prev?.faqs || [];
    if (faqMeta) {
      try {
        const parsed = JSON.parse(faqMeta);
        if (Array.isArray(parsed)) faqs = parsed;
      } catch {
        // keep previous FAQs if parse fails
      }
    }

    const description =
      node.description?.trim() || stripHtml(node.descriptionHtml || "");

    const keySpecs: Record<string, string> = {};
    if (node.vendor) keySpecs.Vendor = node.vendor;
    if (node.productType) keySpecs.Category = node.productType;
    if (node.status) keySpecs.Status = node.status;
    if (node.tags?.length) keySpecs.Tags = node.tags.slice(0, 4).join(", ");

    const draft: ProductRecord = {
      id: `prod_${node.id.split("/").pop() || node.handle}`,
      shopifyId: node.id,
      handle: node.handle,
      title: node.title,
      category: node.productType || "Uncategorized",
      price,
      compareAtPrice,
      sku: firstVariant?.sku || node.handle.toUpperCase().slice(0, 12),
      inventoryQty: node.totalInventory ?? firstVariant?.inventoryQty ?? 0,
      inStock:
        firstVariant?.inventoryTracked === false
          ? false
          : (node.totalInventory ?? firstVariant?.inventoryQty ?? 0) > 0,
      imageUrl: node.featuredImage?.url || "",
      description,
      ingredients: node.tags || [],
      keySpecs,
      aiReadabilityScore: 0,
      schemaStatus: schemaMeta ? "optimized" : "missing",
      faqStatus: faqs.length > 0 ? "published" : "missing",
      policyLinked: Boolean(hasRefundPolicy || schemaMeta),
      llmsIndexed: true,
      issues: [],
      faqs,
      generatedJsonLd: schemaMeta || null,
      shopifyPushStatus: schemaMeta ? "synced" : "idle",
      lastPushedAt: schemaMeta ? syncedAt : null,
      lastAuditedAt: syncedAt,
      aiCitationsCount: prev?.aiCitationsCount ?? 0,
      hallucinationRisk: "low",
      vendor: node.vendor || "",
      canonicalUrl: `${storefrontBase}/products/${node.handle}`,
      gtin,
      variants,
      knowledge: prev?.knowledge,
    };

    const profile =
      existingBrandProfile || buildDefaultBrandProfile(mergedSettings, [draft]);
    draft.knowledge = buildProductKnowledgeFromRecord(draft, profile, mergedSettings);

    const auditResult = auditProduct(draft);
    draft.aiReadabilityScore = auditResult.score;
    draft.issues = auditResult.issues;
    draft.hallucinationRisk = auditResult.hallucinationRisk;

    return draft;
  });

  // 3. Fetch Live Orders (gracefully handle if read_orders scope isn't granted)
  let orders: AttributedOrder[] = [];
  try {
    const orderData = await shopifyGraphQL<{
      orders: {
        edges: Array<{
          node: {
            id: string;
            name: string;
            createdAt: string;
            displayFinancialStatus: string;
            displayFulfillmentStatus: string;
            totalPriceSet: {
              shopMoney: { amount: string; currencyCode: string };
            };
            shippingAddress?: { city?: string; province?: string } | null;
            lineItems: {
              edges: Array<{
                node: { title: string; quantity: number };
              }>;
            };
            customerJourneySummary?: {
              firstVisit?: { referrerUrl?: string | null; landingPage?: string | null } | null;
            } | null;
          };
        }>;
      };
    }>(`{
      orders(first: 25, reverse: true) {
        edges {
          node {
            id
            name
            createdAt
            displayFinancialStatus
            displayFulfillmentStatus
            totalPriceSet {
              shopMoney { amount currencyCode }
            }
            shippingAddress { city province }
            lineItems(first: 3) {
              edges {
                node { title quantity }
              }
            }
            customerJourneySummary {
              firstVisit { referrerUrl landingPage }
            }
          }
        }
      }
    }`);

    orders = orderData.orders.edges.map(({ node }) => {
      const ref = (
        node.customerJourneySummary?.firstVisit?.referrerUrl || ""
      ).toLowerCase();
      let aiSource: AttributedOrder["aiSource"] = "Gemini";
      let confidence: AttributedOrder["confidence"] = "medium";
      if (ref.includes("chatgpt") || ref.includes("openai")) {
        aiSource = "ChatGPT Search";
        confidence = "high";
      } else if (ref.includes("perplexity")) {
        aiSource = "Perplexity";
        confidence = "high";
      } else if (ref.includes("claude")) {
        aiSource = "Claude";
        confidence = "high";
      } else if (ref.includes("gemini") || ref.includes("google")) {
        aiSource = "Gemini";
        confidence = "medium";
      }

      const firstItem = node.lineItems.edges[0]?.node;
      const totalItems = node.lineItems.edges.reduce(
        (sum, li) => sum + li.node.quantity,
        0
      );

      return {
        id: `ord_${node.id.split("/").pop()}`,
        orderNumber: node.name,
        customerCity: node.shippingAddress?.city || "—",
        customerState: node.shippingAddress?.province || "",
        aiSource,
        attributedPrompt:
          node.customerJourneySummary?.firstVisit?.referrerUrl || "Direct Shopify Order",
        productTitle: firstItem?.title || "Order item",
        productId: "",
        amountInr: Math.round(parseFloat(node.totalPriceSet.shopMoney.amount) || 0),
        itemsCount: totalItems || 1,
        confidence,
        status:
          node.displayFulfillmentStatus === "FULFILLED"
            ? "fulfilled"
            : node.displayFinancialStatus === "PAID"
            ? "paid"
            : "processing",
        createdAt: node.createdAt,
      };
    });
  } catch (err) {
    console.warn("Could not fetch Shopify orders (check read_orders scope):", err);
  }

  const llmsTxtContent = generateLlmsTxt(mergedSettings, products);

  return {
    settingsPatch,
    products,
    orders,
    llmsTxtContent,
    shopName: shop.name,
    productCount: products.length,
    orderCount: orders.length,
    syncedAt,
  };
}

interface ShopifyPushResult {
  success: boolean;
  mode: "live_shopify_graphql";
  message: string;
  pushedAt: string;
  metafieldKey: string;
}

const REQUIRED_DEFINITIONS = [
  {
    name: "AI Brand OS JSON-LD Schema",
    namespace: "ai_brand_os",
    key: "json_ld_schema",
    description:
      "Machine-readable Product, Offer, FAQPage, and MerchantReturnPolicy JSON-LD managed by AI Brand OS.",
    type: "json",
    ownerType: "PRODUCT",
    pin: true,
  },
  {
    name: "AI Brand OS FAQ Capsules",
    namespace: "ai_brand_os",
    key: "faq_capsules",
    description:
      "Citation-optimized English & Hinglish FAQ capsules managed by AI Brand OS.",
    type: "json",
    ownerType: "PRODUCT",
    pin: true,
  },
  {
    name: "AI Brand OS Schema Enabled",
    namespace: "ai_brand_os",
    key: "schema_enabled",
    description:
      "Controls whether the AI Brand OS Theme App Extension renders JSON-LD on the storefront.",
    type: "single_line_text_field",
    ownerType: "PRODUCT",
    pin: true,
  },
];

let definitionsEnsured = false;

export async function ensureAiBrandOsMetafieldDefinitions(): Promise<void> {
  if (definitionsEnsured) return;

  const mutation = `
    mutation CreateDef($definition: MetafieldDefinitionInput!) {
      metafieldDefinitionCreate(definition: $definition) {
        createdDefinition {
          id
          namespace
          key
          pinnedPosition
        }
        userErrors {
          field
          message
          code
        }
      }
    }
  `;

  for (const def of REQUIRED_DEFINITIONS) {
    try {
      const data = await shopifyGraphQL<{
        metafieldDefinitionCreate: {
          userErrors: Array<{ field: string[]; message: string; code?: string }>;
        };
      }>(mutation, { definition: def });

      const errs = data?.metafieldDefinitionCreate?.userErrors || [];
      const nonTaken = errs.filter((e) => e.code !== "TAKEN");
      if (nonTaken.length > 0) {
        console.warn(
          `Metafield definition warning for ${def.namespace}.${def.key}:`,
          nonTaken.map((e) => e.message).join("; ")
        );
      }
    } catch (err) {
      // Do not block the metafield value push if definition already exists or scope differs
      console.warn(
        `Could not auto-create metafield definition ${def.namespace}.${def.key}:`,
        err
      );
    }
  }

  definitionsEnsured = true;
}

export async function pushSchemaToShopify(
  product: ProductRecord,
  jsonLd: string
): Promise<ShopifyPushResult> {
  const { domain } = getShopifyConfig();
  const pushedAt = new Date().toISOString();

  await ensureAiBrandOsMetafieldDefinitions();

  const mutation = `
    mutation SetProductAiSchema($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields {
          id
          namespace
          key
          updatedAt
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

  try {
    const data = await shopifyGraphQL<{
      metafieldsSet: {
        userErrors: Array<{ field: string[]; message: string }>;
      };
    }>(mutation, {
      metafields: [
        {
          ownerId: product.shopifyId,
          namespace: "ai_brand_os",
          key: "json_ld_schema",
          type: "json",
          value: jsonLd,
        },
        {
          ownerId: product.shopifyId,
          namespace: "ai_brand_os",
          key: "faq_capsules",
          type: "json",
          value: JSON.stringify(product.faqs),
        },
      ],
    });

    const userErrors = data?.metafieldsSet?.userErrors || [];
    if (userErrors.length > 0) {
      return {
        success: false,
        mode: "live_shopify_graphql",
        message: userErrors.map((e) => e.message).join("; "),
        pushedAt,
        metafieldKey: "ai_brand_os.json_ld_schema",
      };
    }

    return {
      success: true,
      mode: "live_shopify_graphql",
      message: `Live metafields updated on ${domain} for ${product.title}.`,
      pushedAt,
      metafieldKey: "ai_brand_os.json_ld_schema",
    };
  } catch (err) {
    return {
      success: false,
      mode: "live_shopify_graphql",
      message:
        err instanceof Error
          ? err.message
          : "Failed to reach Shopify Admin API",
      pushedAt,
      metafieldKey: "ai_brand_os.json_ld_schema",
    };
  }
}

export async function setProductSchemaPublishingOnShopify(
  product: ProductRecord,
  enabled: boolean,
  jsonLd?: string,
  approvedFaqs?: Array<{ question: string; answer: string }>
): Promise<ShopifyPushResult> {
  const { domain } = getShopifyConfig();
  const pushedAt = new Date().toISOString();

  await ensureAiBrandOsMetafieldDefinitions();

  const metafields: Array<{
    ownerId: string;
    namespace: string;
    key: string;
    type: string;
    value: string;
  }> = [
    {
      ownerId: product.shopifyId,
      namespace: "ai_brand_os",
      key: "schema_enabled",
      type: "single_line_text_field",
      value: enabled ? "true" : "false",
    },
  ];

  if (enabled && jsonLd) {
    metafields.push({
      ownerId: product.shopifyId,
      namespace: "ai_brand_os",
      key: "json_ld_schema",
      type: "json",
      value: jsonLd,
    });
  }

  if (enabled && approvedFaqs) {
    metafields.push({
      ownerId: product.shopifyId,
      namespace: "ai_brand_os",
      key: "faq_capsules",
      type: "json",
      value: JSON.stringify(approvedFaqs),
    });
  }

  const mutation = `
    mutation SetProductAiSchema($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id namespace key updatedAt }
        userErrors { field message }
      }
    }
  `;

  try {
    const data = await shopifyGraphQL<{
      metafieldsSet: { userErrors: Array<{ field: string[]; message: string }> };
    }>(mutation, { metafields });
    const userErrors = data?.metafieldsSet?.userErrors || [];
    if (userErrors.length > 0) {
      return {
        success: false,
        mode: "live_shopify_graphql",
        message: userErrors.map((e) => e.message).join("; "),
        pushedAt,
        metafieldKey: "ai_brand_os.schema_enabled",
      };
    }
    return {
      success: true,
      mode: "live_shopify_graphql",
      message: enabled
        ? `Published structured data to ${domain} for ${product.title}.`
        : `Disabled storefront structured data on ${domain} for ${product.title}.`,
      pushedAt,
      metafieldKey: "ai_brand_os.schema_enabled",
    };
  } catch (err) {
    return {
      success: false,
      mode: "live_shopify_graphql",
      message: err instanceof Error ? err.message : "Failed to update Shopify publishing state",
      pushedAt,
      metafieldKey: "ai_brand_os.schema_enabled",
    };
  }
}

export async function updateShopifyProductDescription(
  product: ProductRecord,
  descriptionHtml: string
): Promise<ShopifyPushResult> {
  const { domain } = getShopifyConfig();
  const pushedAt = new Date().toISOString();

  const mutation = `
    mutation UpdateProductDescription($input: ProductInput!) {
      productUpdate(input: $input) {
        product { id title descriptionHtml updatedAt }
        userErrors { field message }
      }
    }
  `;

  try {
    const data = await shopifyGraphQL<{
      productUpdate: {
        userErrors: Array<{ field: string[]; message: string }>;
      };
    }>(mutation, {
      input: {
        id: product.shopifyId,
        descriptionHtml,
      },
    });
    const userErrors = data?.productUpdate?.userErrors || [];
    if (userErrors.length > 0) {
      return {
        success: false,
        mode: "live_shopify_graphql",
        message: userErrors.map((e) => e.message).join("; "),
        pushedAt,
        metafieldKey: "descriptionHtml",
      };
    }
    return {
      success: true,
      mode: "live_shopify_graphql",
      message: `Updated product descriptionHtml on ${domain} for ${product.title}.`,
      pushedAt,
      metafieldKey: "descriptionHtml",
    };
  } catch (err) {
    return {
      success: false,
      mode: "live_shopify_graphql",
      message:
        err instanceof Error
          ? err.message
          : "Failed to update Shopify product description",
      pushedAt,
      metafieldKey: "descriptionHtml",
    };
  }
}

export async function testShopifyConnection(): Promise<{
  connected: boolean;
  shopName?: string;
  domain: string;
  mode: "live";
  message: string;
}> {
  const { domain } = getShopifyConfig();
  try {
    const data = await shopifyGraphQL<{
      shop: { name: string; myshopifyDomain: string; currencyCode: string };
    }>(`{ shop { name myshopifyDomain currencyCode } }`);
    const shop = data.shop;
    return {
      connected: true,
      shopName: shop.name,
      domain: shop.myshopifyDomain || domain,
      mode: "live",
      message: `Connected to live Shopify store: ${shop.name} (${shop.currencyCode}).`,
    };
  } catch (err) {
    return {
      connected: false,
      domain,
      mode: "live",
      message:
        err instanceof Error ? err.message : "Failed to connect to Shopify.",
    };
  }
}

// Re-export helper so callers can use it if needed
export { generateProductJsonLd };
