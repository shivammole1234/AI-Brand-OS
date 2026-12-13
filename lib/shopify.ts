import { AttributedOrder, BrandSettings, FAQItem, ProductRecord } from "./types";
import { auditProduct, generateLlmsTxt, generateProductJsonLd } from "./audit";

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
  currentSettings: BrandSettings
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
                sku: string | null;
                price: string;
                compareAtPrice: string | null;
                inventoryQuantity: number | null;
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
          variants(first: 5) {
            edges {
              node {
                id
                sku
                price
                compareAtPrice
                inventoryQuantity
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

  const products: ProductRecord[] = productData.products.edges.map(({ node }) => {
    const firstVariant = node.variants.edges[0]?.node;
    const price = firstVariant ? Math.round(parseFloat(firstVariant.price) || 0) : 0;
    const compareAtPrice = firstVariant?.compareAtPrice
      ? Math.round(parseFloat(firstVariant.compareAtPrice) || 0)
      : undefined;

    const schemaMeta = node.metafields.edges.find(
      (e) => e.node.key === "json_ld_schema"
    )?.node.value;
    const faqMeta = node.metafields.edges.find(
      (e) => e.node.key === "faq_capsules"
    )?.node.value;

    let faqs: FAQItem[] = [];
    if (faqMeta) {
      try {
        const parsed = JSON.parse(faqMeta);
        if (Array.isArray(parsed)) faqs = parsed;
      } catch {
        faqs = [];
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
      inventoryQty: node.totalInventory ?? firstVariant?.inventoryQuantity ?? 0,
      inStock: (node.totalInventory ?? 1) > 0,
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
      aiCitationsCount: 0,
      hallucinationRisk: "low",
    };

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

export async function pushSchemaToShopify(
  product: ProductRecord,
  jsonLd: string
): Promise<ShopifyPushResult> {
  const { domain } = getShopifyConfig();
  const pushedAt = new Date().toISOString();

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
