import fs from "fs/promises";
import path from "path";
import { DashboardSummary, StoreSchema } from "./types";
import { buildEmptyLiveStore } from "./seed";
import { buildProductKnowledgeFromRecord, ensureBrandProfile } from "./knowledge";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "store.json");

export async function ensureStore(): Promise<StoreSchema> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as StoreSchema;
    parsed.settings.geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    parsed.settings.shopifyConnected = Boolean(
      process.env.SHOPIFY_ADMIN_TOKEN?.trim() &&
        process.env.SHOPIFY_STORE_DOMAIN?.trim()
    );
    if (process.env.SHOPIFY_STORE_DOMAIN?.trim()) {
      parsed.settings.shopifyDomain = process.env.SHOPIFY_STORE_DOMAIN.trim();
    }
    const profile = ensureBrandProfile(parsed);
    parsed.products = parsed.products.map((p) => ({
      ...p,
      knowledge:
        p.knowledge || buildProductKnowledgeFromRecord(p, profile, parsed.settings),
    }));
    return parsed;
  } catch {
    const empty = buildEmptyLiveStore();
    await writeStore(empty);
    return empty;
  }
}

export async function readStore(): Promise<StoreSchema> {
  return ensureStore();
}

export async function writeStore(store: StoreSchema): Promise<StoreSchema> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  store.lastUpdatedAt = new Date().toISOString();
  const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(store, null, 2), "utf-8");
  await fs.rename(tmpPath, STORE_PATH);
  return store;
}

export async function resetStore(): Promise<StoreSchema> {
  const empty = buildEmptyLiveStore();
  return writeStore(empty);
}

export function computeDashboardSummary(store: StoreSchema): DashboardSummary {
  const totalProductsCount = store.products.length;
  const aiReadinessScore =
    totalProductsCount > 0
      ? Math.round(
          store.products.reduce((acc, p) => acc + p.aiReadabilityScore, 0) /
            totalProductsCount
        )
      : 0;

  const optimizedProductsCount = store.products.filter(
    (p) => p.schemaStatus === "optimized"
  ).length;

  const totalSims = store.simulations.length;
  const mentionedSims = store.simulations.filter((s) => s.brandMentioned).length;
  const shareOfAiVoice =
    totalSims > 0 ? Math.round((mentionedSims / totalSims) * 100) : 0;

  const activeHallucinations = store.simulations.filter(
    (s) => s.hallucinationDetected
  ).length;
  const hijackedSims = store.simulations.filter(
    (s) => s.competitorHijacks.length > 0
  ).length;
  const competitorHijackRate =
    totalSims > 0 ? Math.round((hijackedSims / totalSims) * 100) : 0;

  const totalBotCrawls14d = store.dailyBotMetrics.reduce(
    (acc, d) => acc + d.total,
    0
  );
  const firstHalf = store.dailyBotMetrics
    .slice(0, 7)
    .reduce((a, b) => a + b.total, 0);
  const secondHalf = store.dailyBotMetrics
    .slice(7)
    .reduce((a, b) => a + b.total, 0);
  const botCrawlGrowth =
    firstHalf > 0
      ? Math.round(((secondHalf - firstHalf) / firstHalf) * 100)
      : 0;

  const unindexedCount = store.products.filter((p) => !p.llmsIndexed).length;
  const llmsTxtStatus = !store.llmsTxtContent
    ? "missing"
    : unindexedCount > 0
    ? "outdated"
    : "active";

  const aiAttributedRevenueInr = store.orders.reduce(
    (acc, o) => acc + o.amountInr,
    0
  );
  const aiAttributedOrdersCount = store.orders.length;
  const avgOrderValueInr =
    aiAttributedOrdersCount > 0
      ? Math.round(aiAttributedRevenueInr / aiAttributedOrdersCount)
      : 0;

  return {
    aiReadinessScore,
    shareOfAiVoice,
    shareOfVoiceChange: 0,
    activeHallucinations,
    competitorHijackRate,
    totalBotCrawls14d,
    botCrawlGrowth,
    llmsTxtStatus,
    aiAttributedRevenueInr,
    aiAttributedOrdersCount,
    avgOrderValueInr,
    optimizedProductsCount,
    totalProductsCount,
  };
}
