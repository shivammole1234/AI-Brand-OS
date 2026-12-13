export interface BrandSettings {
  brandName: string;
  tagline: string;
  storefrontUrl: string;
  shopifyDomain: string;
  currency: "INR";
  country: "IN";
  supportEmail: string;
  returnWindowDays: number;
  freeShippingThreshold: number;
  codAvailable: boolean;
  lastShopifySync: string | null;
  shopifyConnected: boolean;
  geminiConfigured: boolean;
  competitors: string[];
  aiCrawlersAllowed: {
    "OAI-SearchBot": boolean;
    "Google-Extended": boolean;
    "PerplexityBot": boolean;
    "ClaudeBot": boolean;
    "GPTBot": boolean;
  };
}

export interface AuditIssue {
  id: string;
  severity: "critical" | "warning" | "info";
  category: "schema" | "content" | "policy" | "pricing" | "faq";
  title: string;
  description: string;
  impact: string;
  fixAvailable: boolean;
}

export interface FAQItem {
  question: string;
  answer: string;
}

export interface ProductRecord {
  id: string;
  shopifyId: string;
  handle: string;
  title: string;
  category: string;
  price: number; // INR
  compareAtPrice?: number; // MRP in INR
  sku: string;
  inventoryQty: number;
  inStock: boolean;
  imageUrl: string;
  description: string;
  ingredients: string[];
  keySpecs: Record<string, string>;
  aiReadabilityScore: number; // 0-100
  schemaStatus: "missing" | "partial" | "optimized";
  faqStatus: "missing" | "draft" | "published";
  policyLinked: boolean;
  llmsIndexed: boolean;
  issues: AuditIssue[];
  faqs: FAQItem[];
  generatedJsonLd: string | null;
  shopifyPushStatus: "idle" | "synced" | "pending" | "failed";
  lastPushedAt: string | null;
  lastAuditedAt: string;
  aiCitationsCount: number;
  hallucinationRisk: "low" | "medium" | "high";
}

export interface PromptScenario {
  id: string;
  query: string;
  language: "English" | "Hinglish";
  intent: "discovery" | "comparison" | "policy" | "purchase";
  targetProductId?: string;
  lastRunAt: string | null;
}

export interface GroundingSource {
  title: string;
  url: string;
  domain: string;
}

export interface SimulationResult {
  id: string;
  promptId: string;
  query: string;
  language: "English" | "Hinglish";
  intent: "discovery" | "comparison" | "policy" | "purchase";
  engine: "Gemini 3.5 Flash Lite" | "Gemini 2.5 Flash" | "ChatGPT Search" | "Perplexity";
  mode: "live_gemini_grounded" | "live_gemini_text" | "simulated_demo";
  timestamp: string;
  brandMentioned: boolean;
  rankPosition: number | null; // 1 = top pick, null = not mentioned
  sentiment: "positive" | "neutral" | "negative";
  competitorHijacks: string[];
  citedUrls: GroundingSource[];
  groundingQueries: string[];
  hallucinationDetected: boolean;
  hallucinationType: "none" | "price_mismatch" | "policy_mismatch" | "spec_mismatch";
  hallucinationDetails: string | null;
  responseSnippet: string;
  recommendedFix: string | null;
  shareOfVoiceDelta: number;
}

export interface BotTelemetryEvent {
  id: string;
  botName: "OAI-SearchBot" | "Google-Extended" | "PerplexityBot" | "ClaudeBot" | "GPTBot";
  path: string;
  statusCode: 200 | 304 | 403 | 404;
  latencyMs: number;
  bytesServed: number;
  timestamp: string;
  userAgent: string;
  parsedSuccessfully: boolean;
}

export interface DailyBotMetric {
  date: string; // e.g., "Dec 01"
  "OAI-SearchBot": number;
  "Google-Extended": number;
  "PerplexityBot": number;
  "ClaudeBot": number;
  total: number;
}

export interface AttributedOrder {
  id: string;
  orderNumber: string;
  customerCity: string;
  customerState: string;
  aiSource: "Gemini" | "ChatGPT Search" | "Perplexity" | "Claude";
  attributedPrompt: string;
  productTitle: string;
  productId: string;
  amountInr: number;
  itemsCount: number;
  confidence: "high" | "medium";
  status: "paid" | "fulfilled" | "processing";
  createdAt: string;
}

export interface StoreSchema {
  version: number;
  settings: BrandSettings;
  products: ProductRecord[];
  prompts: PromptScenario[];
  simulations: SimulationResult[];
  botEvents: BotTelemetryEvent[];
  dailyBotMetrics: DailyBotMetric[];
  orders: AttributedOrder[];
  llmsTxtContent: string;
  lastUpdatedAt: string;
}

export interface DashboardSummary {
  aiReadinessScore: number;
  shareOfAiVoice: number;
  shareOfVoiceChange: number;
  activeHallucinations: number;
  competitorHijackRate: number;
  totalBotCrawls14d: number;
  botCrawlGrowth: number;
  llmsTxtStatus: "active" | "outdated" | "missing";
  aiAttributedRevenueInr: number;
  aiAttributedOrdersCount: number;
  avgOrderValueInr: number;
  optimizedProductsCount: number;
  totalProductsCount: number;
}
