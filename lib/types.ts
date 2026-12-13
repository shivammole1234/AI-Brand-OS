export type KnowledgeStatus = "verified" | "pending" | "rejected" | "unknown";

export type KnowledgeSourceType =
  | "shopify_sync"
  | "merchant_input"
  | "ai_generated"
  | "system_derived";

export interface KnowledgeFact<T = string> {
  value: T;
  source: string;
  sourceType: KnowledgeSourceType;
  status: KnowledgeStatus;
  updatedAt: string;
}

export interface BrandSocialLinks {
  instagram?: string;
  facebook?: string;
  youtube?: string;
  twitter?: string;
  linkedin?: string;
}

export interface PolicyEntry {
  value: string;
  approved: boolean;
  updatedAt: string;
}

export interface BrandPolicies {
  shipping: PolicyEntry;
  deliveryEstimates: PolicyEntry;
  cod: PolicyEntry;
  returns: PolicyEntry;
  refunds: PolicyEntry;
  exchanges: PolicyEntry;
  cancellation: PolicyEntry;
  contact: PolicyEntry;
}

export interface ProductClaim {
  id: string;
  statement: string;
  evidence: string;
  sourceType: KnowledgeSourceType;
  status: KnowledgeStatus;
  updatedAt: string;
}

export interface ProductAISuggestions {
  missingInfo: string[];
  suggestedDescription: string;
  suggestedUsage: string;
  customerQuestions: string[];
  suggestedFaqs: FAQItem[];
  provider: string;
  model: string;
  generatedAt: string;
}

export interface BrandProfile {
  officialName: string;
  description: string;
  websiteUrl: string;
  logoUrl: string;
  industry: string;
  productCategories: string[];
  contactEmail: string;
  contactPhone: string;
  supportUrl: string;
  socialLinks: BrandSocialLinks;
  shippingPolicyUrl: string;
  returnPolicyUrl: string;
  policies?: BrandPolicies;
  updatedAt: string;
}

export interface ProductVariant {
  id: string;
  title: string;
  sku: string;
  price: number;
  compareAtPrice?: number;
  barcode?: string; // GTIN / EAN / UPC
  inventoryQty: number | null;
  inStock: boolean | null;
  inventoryItemId?: string;
  inventoryTracked?: boolean | null;
  inventoryPolicy?: "DENY" | "CONTINUE" | string;
  inventorySyncedAt?: string;
}

export interface ProductPublishingState {
  enabled: boolean;
  status: "disabled" | "pending_approval" | "published" | "error";
  lastPublishedAt: string | null;
  lastError: string | null;
  duplicateSchemaDetected: boolean;
  duplicateSchemaNotes: string[];
  faqsVisibleOnStorefront: boolean;
}

export interface ProductKnowledgeProfile {
  productId: string;
  identity: KnowledgeFact<string>; // handle / SKU / Shopify ID
  brand: KnowledgeFact<string>;
  title: KnowledgeFact<string>;
  description: KnowledgeFact<string>;
  canonicalUrl: KnowledgeFact<string>;
  images: KnowledgeFact<string[]>;
  sku: KnowledgeFact<string>;
  gtin: KnowledgeFact<string>;
  price: KnowledgeFact<number>;
  currency: KnowledgeFact<string>;
  inventoryStatus: KnowledgeFact<string>;
  ingredients: KnowledgeFact<string[]>;
  specifications: KnowledgeFact<Record<string, string>>;
  benefits: KnowledgeFact<string[]>;
  intendedUsage: KnowledgeFact<string>;
  usageInstructions: KnowledgeFact<string>;
  certifications: KnowledgeFact<string[]>;
  faqVerification: KnowledgeStatus; // AI-generated FAQs default to pending
  shippingInfo: KnowledgeFact<string>;
  returnInfo: KnowledgeFact<string>;
  evidenceNote: KnowledgeFact<string>;
  claims?: ProductClaim[];
  aiSuggestions?: ProductAISuggestions;
  approvedForDistribution?: boolean;
  approvedAt?: string | null;
  updatedAt: string;
}

export interface CompletenessCheck {
  key: string;
  label: string;
  weight: number;
  score: number;
  present: boolean;
  status: KnowledgeStatus;
  recommendation?: string;
}

export interface ProductCompletenessReport {
  score: number; // 0-100
  isComplete: boolean; // score >= 80
  verifiedFactsCount: number;
  pendingFactsCount: number;
  missingFields: string[];
  recommendations: string[];
  checks: CompletenessCheck[];
}

export interface KnowledgeSummary {
  totalProducts: number;
  completeProducts: number;
  incompleteProducts: number;
  averageCompleteness: number;
  verifiedFacts: number;
  pendingClaims: number;
  missingInfoCount: number;
  lastSyncAt: string | null;
}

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
  globalSchemaPublishingEnabled?: boolean;
  llmsTxtPublishingEnabled?: boolean;
  llmsTxtLastGeneratedAt?: string | null;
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
  // Canonical Knowledge Engine extensions (optional for backward compatibility)
  vendor?: string;
  canonicalUrl?: string;
  gtin?: string;
  variants?: ProductVariant[];
  knowledge?: ProductKnowledgeProfile;
  publishing?: ProductPublishingState;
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
  engine: "Groq" | "OpenRouter" | "Gemini 3.5 Flash Lite" | "Gemini 2.5 Flash" | "ChatGPT Search" | "Perplexity";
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

export type ContentCategory = "product" | "brand" | "discovery";

export type ContentAssetType =
  | "product_description"
  | "product_summary"
  | "product_detailed"
  | "product_faq"
  | "ingredient_explanation"
  | "usage_instructions"
  | "product_comparison"
  | "brand_overview"
  | "brand_about"
  | "brand_philosophy"
  | "brand_faq"
  | "category_intro"
  | "educational_article"
  | "selection_guide"
  | "buying_guide"
  | "category_faq";

export type ContentAssetStatus =
  | "draft"
  | "in_review"
  | "approved"
  | "published"
  | "rejected"
  | "archived";

export interface ContentVersion {
  version: number;
  title: string;
  body: string;
  status: ContentAssetStatus;
  createdAt: string;
  createdBy: "ai" | "merchant";
  provider?: string;
  model?: string;
  note?: string;
}

export interface ContentValidationIssue {
  code: string;
  severity: "error" | "warning";
  message: string;
}

export interface ContentValidationResult {
  valid: boolean;
  classification:
    | "verified_facts_only"
    | "requires_confirmation"
    | "insufficient_facts";
  issues: ContentValidationIssue[];
  checkedAt: string;
}

export interface ContentAsset {
  id: string;
  title: string;
  category: ContentCategory;
  type: ContentAssetType;
  status: ContentAssetStatus;
  productId?: string;
  productTitle?: string;
  body: string;
  generatedBody: string;
  sourceProductIds: string[];
  sourceFactFields: string[];
  missingFacts: string[];
  provider?: string;
  model?: string;
  validation: ContentValidationResult;
  versions: ContentVersion[];
  shopifyField?: "descriptionHtml" | "faq_capsules" | null;
  publishedAt: string | null;
  publishedContent: string | null;
  lastPublishError: string | null;
  createdAt: string;
  updatedAt: string;
}

export type DiscoveryPromptCategory =
  | "brand"
  | "product"
  | "category"
  | "competitor_comparison"
  | "custom";

export interface DiscoveryPrompt {
  id: string;
  text: string;
  category: DiscoveryPromptCategory;
  targetProductId?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastRunAt: string | null;
}

export interface DiscoveryCompetitor {
  id: string;
  name: string;
  websiteUrl?: string;
  categories: string[];
  trackingStatus: "active" | "paused";
  createdAt: string;
}

export interface DiscoveryCitation {
  url: string;
  domain: string;
  title?: string;
  classification: "official" | "competitor" | "third_party";
}

export interface DiscoveryPriceCheck {
  productId: string;
  productTitle: string;
  expectedPrice: number;
  currency: string;
  quotedPrice?: number;
  accurate: boolean;
  note: string;
}

export interface DiscoveryObservation {
  id: string;
  promptId: string;
  promptText: string;
  promptCategory: DiscoveryPromptCategory;
  targetProductId?: string;
  runKey?: string; // Duplicate run protection
  status: "succeeded" | "failed";
  provider: string;
  model: string;
  queryMethod: string;
  executedAt: string;
  latencyMs: number;
  rawResponse: string;
  error?: string;
  brandMentioned: boolean;
  brandMentionOrder: number | null;
  mentionedProducts: Array<{ id: string; title: string }>;
  mentionedCompetitors: string[];
  coOccurrenceWithBrand: boolean;
  citationAvailability: "available" | "unavailable";
  citations: DiscoveryCitation[];
  officialDomainCited: boolean;
  priceChecks: DiscoveryPriceCheck[];
  productAccuracyWarnings: string[];
  unsupportedClaims: string[];
}

export interface RateMetric {
  numerator: number;
  denominator: number;
  percentage: number;
}

export interface DiscoveryMetrics {
  totalPrompts: number;
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  measurementPeriodStart: string | null;
  measurementPeriodEnd: string | null;
  sampleSizeWarning: boolean;
  brandMentionRate: RateMetric;
  productMentionRate: RateMetric;
  officialCitationRate: RateMetric;
  competitorMentionRate: RateMetric;
  productAccuracyWarningsCount: number;
  unsupportedClaimsCount: number;
}

export interface DiscoveryState {
  prompts: DiscoveryPrompt[];
  competitors: DiscoveryCompetitor[];
  observations: DiscoveryObservation[];
}

export type CrawlerVerificationStatus =
  | "ua_identified"
  | "ip_verified"
  | "verification_unavailable"
  | "suspected_spoofed";

export interface CrawlerRegistryEntry {
  name: string;
  patterns: string[];
  operator: string;
  purpose: string;
  isAiCrawler: boolean;
  verificationMethod: string;
  lastUpdatedAt: string;
}

export interface CrawlerTelemetryEvent {
  id: string;
  timestamp: string;
  userAgent: string;
  crawlerName: string;
  isAiCrawler: boolean;
  requestedUrl: string;
  httpStatus?: number;
  referrer?: string;
  collectionSource: string;
  verificationStatus: CrawlerVerificationStatus;
  productId?: string;
  productHandle?: string;
}

export type ReferralClassification =
  | "confirmed_ai"
  | "probable_ai"
  | "unknown"
  | "non_ai";

export interface ReferralSessionRecord {
  sessionId: string;
  classification: ReferralClassification;
  evidence: string;
  sourceDomain?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  landingPage: string;
  firstTouchAt: string;
  lastTouchAt: string;
  expiresAt: string;
}

export type AttributionModel = "first_touch" | "last_touch";

export type AttributionCategory =
  | "ai_attributed"
  | "ai_assisted"
  | "non_ai"
  | "unattributed";

export type AttributionConfidence = "high" | "medium" | "low";

export interface OrderAttributionRecord {
  orderRef: string;
  shopifyOrderId: string;
  currency: string;
  grossAmount: number;
  refundAmount: number;
  cancelled: boolean;
  paymentStatus: "created" | "paid" | "refunded" | "cancelled";
  category: AttributionCategory;
  confidence: AttributionConfidence;
  evidence: string;
  referralSource?: string;
  sessionId?: string;
  attributionModel: AttributionModel;
  attributionWindowDays: number;
  firstTouchAt?: string;
  lastTouchAt?: string;
  orderCreatedAt: string;
  processedAt: string;
  productIds: string[];
}

export interface ProcessedWebhookRecord {
  webhookId: string;
  topic: string;
  processedAt: string;
  orderRef?: string;
}

export interface TelemetryV2State {
  crawlerEvents: CrawlerTelemetryEvent[];
  referralSessions: ReferralSessionRecord[];
  orderAttributions: OrderAttributionRecord[];
  processedWebhooks: ProcessedWebhookRecord[];
  attributionModel: AttributionModel;
  attributionWindowDays: number;
  retentionDays: number;
}

export interface StoreSchema {
  version: number;
  settings: BrandSettings;
  brandProfile?: BrandProfile;
  products: ProductRecord[];
  prompts: PromptScenario[];
  simulations: SimulationResult[];
  botEvents: BotTelemetryEvent[];
  dailyBotMetrics: DailyBotMetric[];
  orders: AttributedOrder[];
  llmsTxtContent: string;
  contentAssets?: ContentAsset[];
  discovery?: DiscoveryState;
  telemetryV2?: TelemetryV2State;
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
