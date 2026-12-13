import {
  CrawlerRegistryEntry,
  CrawlerTelemetryEvent,
  CrawlerVerificationStatus,
} from "../types";
import { isValidHttpUrl } from "../schema/approval";

export const MAX_CRAWLER_PAYLOAD_BYTES = 64 * 1024; // 64 KB cap

export const CRAWLER_REGISTRY: CrawlerRegistryEntry[] = [
  {
    name: "OAI-SearchBot",
    patterns: ["OAI-SearchBot"],
    operator: "OpenAI",
    purpose: "Search indexing for ChatGPT Search",
    isAiCrawler: true,
    verificationMethod: "Published JSON IP list (external check required)",
    lastUpdatedAt: "2026-12-13",
  },
  {
    name: "GPTBot",
    patterns: ["GPTBot"],
    operator: "OpenAI",
    purpose: "Model training crawl",
    isAiCrawler: true,
    verificationMethod: "Published JSON IP list (external check required)",
    lastUpdatedAt: "2026-12-13",
  },
  {
    name: "Google-Extended",
    patterns: ["Google-Extended"],
    operator: "Google",
    purpose: "Gemini / AI grounding token",
    isAiCrawler: true,
    verificationMethod: "Reverse DNS / Google IP ranges (external check required)",
    lastUpdatedAt: "2026-12-13",
  },
  {
    name: "Googlebot",
    patterns: ["Googlebot"],
    operator: "Google",
    purpose: "General web search (distinct from Google-Extended)",
    isAiCrawler: false,
    verificationMethod: "Reverse DNS / Google IP ranges",
    lastUpdatedAt: "2026-12-13",
  },
  {
    name: "PerplexityBot",
    patterns: ["PerplexityBot"],
    operator: "Perplexity",
    purpose: "Search indexing for Perplexity answers",
    isAiCrawler: true,
    verificationMethod: "Published IP list (external check required)",
    lastUpdatedAt: "2026-12-13",
  },
  {
    name: "ClaudeBot",
    patterns: ["ClaudeBot", "anthropic-ai"],
    operator: "Anthropic",
    purpose: "Claude web retrieval / crawling",
    isAiCrawler: true,
    verificationMethod: "Official docs / IP verification",
    lastUpdatedAt: "2026-12-13",
  },
  {
    name: "Applebot-Extended",
    patterns: ["Applebot-Extended"],
    operator: "Apple",
    purpose: "Apple Intelligence training opt-in/out",
    isAiCrawler: true,
    verificationMethod: "Reverse DNS / Apple IP ranges",
    lastUpdatedAt: "2026-12-13",
  },
];

export function matchCrawlerFromUserAgent(ua: string): {
  crawlerName: string;
  isAiCrawler: boolean;
  matched: boolean;
} {
  const lower = (ua || "").toLowerCase();
  for (const entry of CRAWLER_REGISTRY) {
    if (entry.patterns.some((p) => lower.includes(p.toLowerCase()))) {
      return {
        crawlerName: entry.name,
        isAiCrawler: entry.isAiCrawler,
        matched: true,
      };
    }
  }
  return {
    crawlerName: "Unknown",
    isAiCrawler: false,
    matched: false,
  };
}

/**
 * Strictly separates User-Agent matching from actual IP/range verification.
 * A matching UA alone is NEVER marked ip_verified.
 */
export function resolveCrawlerVerification(input: {
  uaMatched: boolean;
  ipVerified?: boolean | null;
  suspectedSpoof?: boolean;
}): CrawlerVerificationStatus {
  if (input.suspectedSpoof) return "suspected_spoofed";
  if (!input.uaMatched) return "verification_unavailable";
  if (input.ipVerified === true) return "ip_verified";
  if (input.ipVerified === false) return "suspected_spoofed";
  return "ua_identified";
}

export function normalizeCrawlerEvent(
  raw: {
    id: string;
    timestamp?: string;
    userAgent: string;
    requestedUrl: string;
    httpStatus?: number;
    referrer?: string;
    collectionSource: string;
    ipVerified?: boolean | null;
    suspectedSpoof?: boolean;
    productId?: string;
    productHandle?: string;
  }
): { event?: CrawlerTelemetryEvent; error?: string } {
  if (!raw.id || !raw.userAgent || !raw.requestedUrl || !raw.collectionSource) {
    return { error: "Missing required fields: id, userAgent, requestedUrl, collectionSource." };
  }
  const urlStr = raw.requestedUrl.trim();
  if (!urlStr.startsWith("/") && !isValidHttpUrl(urlStr)) {
    return { error: `Invalid requestedUrl: ${urlStr}` };
  }
  const match = matchCrawlerFromUserAgent(raw.userAgent);
  const verificationStatus = resolveCrawlerVerification({
    uaMatched: match.matched,
    ipVerified: raw.ipVerified,
    suspectedSpoof: raw.suspectedSpoof,
  });

  return {
    event: {
      id: raw.id.trim(),
      timestamp: raw.timestamp || new Date().toISOString(),
      userAgent: raw.userAgent.slice(0, 240),
      crawlerName: match.crawlerName,
      isAiCrawler: match.isAiCrawler,
      requestedUrl: raw.requestedUrl.slice(0, 500),
      httpStatus:
        typeof raw.httpStatus === "number" && raw.httpStatus >= 100 && raw.httpStatus < 600
          ? raw.httpStatus
          : undefined,
      referrer: raw.referrer ? raw.referrer.slice(0, 300) : undefined,
      collectionSource: raw.collectionSource.slice(0, 80),
      verificationStatus,
      productId: raw.productId,
      productHandle: raw.productHandle,
    },
  };
}

export function computeCrawlerMetrics(
  events: CrawlerTelemetryEvent[],
  filters: {
    crawler?: string;
    verificationStatus?: string;
    httpStatus?: number;
    productHandle?: string;
    fromIso?: string;
    toIso?: string;
  } = {}
) {
  const filtered = events.filter((e) => {
    if (filters.crawler && e.crawlerName !== filters.crawler) return false;
    if (filters.verificationStatus && e.verificationStatus !== filters.verificationStatus) return false;
    if (filters.httpStatus && e.httpStatus !== filters.httpStatus) return false;
    if (filters.productHandle && e.productHandle !== filters.productHandle) return false;
    if (filters.fromIso && e.timestamp < filters.fromIso) return false;
    if (filters.toIso && e.timestamp > filters.toIso) return false;
    return true;
  });

  const byCrawler: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  const bySource: Record<string, number> = {};
  const byDate: Record<string, number> = {};
  const byProduct: Record<string, number> = {};

  for (const e of filtered) {
    byCrawler[e.crawlerName] = (byCrawler[e.crawlerName] || 0) + 1;
    const st = e.httpStatus ? String(e.httpStatus) : "unknown";
    byStatus[st] = (byStatus[st] || 0) + 1;
    bySource[e.collectionSource] = (bySource[e.collectionSource] || 0) + 1;
    const day = e.timestamp.slice(0, 10);
    byDate[day] = (byDate[day] || 0) + 1;
    if (e.productHandle) {
      byProduct[e.productHandle] = (byProduct[e.productHandle] || 0) + 1;
    }
  }

  const timestamps = filtered.map((e) => e.timestamp).sort();

  return {
    totalObserved: filtered.length,
    verifiedCount: filtered.filter((e) => e.verificationStatus === "ip_verified").length,
    unverifiedCount: filtered.filter((e) => e.verificationStatus !== "ip_verified").length,
    suspectedSpoofedCount: filtered.filter(
      (e) => e.verificationStatus === "suspected_spoofed"
    ).length,
    lastObservedAt: timestamps[timestamps.length - 1] || null,
    byCrawler,
    byStatus,
    bySource,
    byDate,
    byProduct,
  };
}
