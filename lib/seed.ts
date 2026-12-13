import { StoreSchema } from "./types";

export function buildEmptyLiveStore(): StoreSchema {
  const domain = process.env.SHOPIFY_STORE_DOMAIN?.trim() || "";
  return {
    version: 2,
    lastUpdatedAt: new Date().toISOString(),
    settings: {
      brandName: domain || "Shopify Store",
      tagline: "",
      storefrontUrl: domain ? `https://${domain}` : "",
      shopifyDomain: domain,
      currency: "INR",
      country: "IN",
      supportEmail: "",
      returnWindowDays: 14,
      freeShippingThreshold: 0,
      codAvailable: true,
      lastShopifySync: null,
      shopifyConnected: Boolean(
        process.env.SHOPIFY_ADMIN_TOKEN?.trim() && domain
      ),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      competitors: ["Amazon India", "Flipkart", "Myntra", "Nykaa", "Blinkit"],
      aiCrawlersAllowed: {
        "OAI-SearchBot": true,
        "Google-Extended": true,
        "PerplexityBot": true,
        "ClaudeBot": true,
        "GPTBot": false,
      },
    },
    products: [],
    prompts: [],
    simulations: [],
    botEvents: [],
    dailyBotMetrics: [],
    orders: [],
    llmsTxtContent: "",
  };
}
