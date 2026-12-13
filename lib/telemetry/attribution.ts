import {
  AttributionCategory,
  AttributionConfidence,
  AttributionModel,
  OrderAttributionRecord,
  ReferralClassification,
  ReferralSessionRecord,
} from "../types";
import { matchCrawlerFromUserAgent } from "./crawler";

export const KNOWN_AI_REFERRAL_DOMAINS = [
  "chatgpt.com",
  "chat.openai.com",
  "perplexity.ai",
  "gemini.google.com",
  "copilot.microsoft.com",
  "claude.ai",
];

const SENSITIVE_QUERY_KEYS = new Set([
  "email",
  "phone",
  "mobile",
  "token",
  "key",
  "password",
  "auth",
  "signature",
  "code",
]);

export function redactSensitiveParams(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
        parsed.searchParams.set(key, "[REDACTED]");
      }
    }
    return parsed.toString();
  } catch {
    return urlStr;
  }
}

function getHostname(urlStr: string | undefined): string {
  if (!urlStr) return "";
  try {
    return new URL(urlStr).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

export function classifyReferralSession(input: {
  sessionId: string;
  userAgent?: string;
  referrerUrl?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  landingPage: string;
  timestamp?: string;
  windowDays?: number;
}): { session?: ReferralSessionRecord; rejectedAsCrawler?: boolean } {
  // Never classify crawler requests as human referral sessions
  if (input.userAgent && matchCrawlerFromUserAgent(input.userAgent).matched) {
    return { rejectedAsCrawler: true };
  }

  const now = input.timestamp || new Date().toISOString();
  const windowDays = input.windowDays ?? 7;
  const expiresAt = new Date(
    new Date(now).getTime() + windowDays * 24 * 60 * 60 * 1000
  ).toISOString();

  const refHost = getHostname(input.referrerUrl);
  const utmSource = (input.utmSource || "").trim().toLowerCase();
  const matchedDomain = KNOWN_AI_REFERRAL_DOMAINS.find(
    (d) => refHost === d || refHost.endsWith(`.${d}`)
  );

  let classification: ReferralClassification = "unknown";
  let evidence = "No referrer or campaign attribution parameter present.";
  let sourceDomain: string | undefined = refHost || undefined;

  if (matchedDomain) {
    classification = "confirmed_ai";
    evidence = `Referrer matched known AI domain (${matchedDomain}).`;
    sourceDomain = matchedDomain;
  } else if (
    utmSource &&
    KNOWN_AI_REFERRAL_DOMAINS.some((d) =>
      utmSource.includes(d.split(".")[0])
    )
  ) {
    classification = "probable_ai";
    evidence = `UTM source (${utmSource}) indicates AI assistant campaign referral.`;
    sourceDomain = utmSource;
  } else if (refHost) {
    classification = "non_ai";
    evidence = `Referrer (${refHost}) is not in the known AI referral list.`;
  }

  return {
    session: {
      sessionId: input.sessionId.trim(),
      classification,
      evidence,
      sourceDomain,
      utmSource: input.utmSource?.trim() || undefined,
      utmMedium: input.utmMedium?.trim() || undefined,
      utmCampaign: input.utmCampaign?.trim() || undefined,
      landingPage: redactSensitiveParams(input.landingPage),
      firstTouchAt: now,
      lastTouchAt: now,
      expiresAt,
    },
  };
}

export function attributeOrderToSession(params: {
  orderRef: string;
  shopifyOrderId: string;
  currency: string;
  grossAmount: number;
  refundAmount?: number;
  cancelled?: boolean;
  paymentStatus: OrderAttributionRecord["paymentStatus"];
  orderCreatedAt: string;
  productIds?: string[];
  sessions: ReferralSessionRecord[];
  matchedSessionId?: string;
  model?: AttributionModel;
  windowDays?: number;
  ambiguousMatch?: boolean;
}): OrderAttributionRecord {
  const model = params.model || "last_touch";
  const windowDays = params.windowDays ?? 7;
  const orderTime = new Date(params.orderCreatedAt).getTime();
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const processedAt = new Date().toISOString();

  const matching = params.matchedSessionId
    ? params.sessions.filter((s) => s.sessionId === params.matchedSessionId)
    : [];

  const validTouchpoints = matching.filter((s) => {
    const touchTime = new Date(
      model === "first_touch" ? s.firstTouchAt : s.lastTouchAt
    ).getTime();
    return Number.isFinite(touchTime) && orderTime >= touchTime && orderTime - touchTime <= windowMs;
  });

  const sorted = [...validTouchpoints].sort((a, b) => {
    const at = new Date(model === "first_touch" ? a.firstTouchAt : a.lastTouchAt).getTime();
    const bt = new Date(model === "first_touch" ? b.firstTouchAt : b.lastTouchAt).getTime();
    return model === "first_touch" ? at - bt : bt - at;
  });

  const picked = sorted[0];

  let category: AttributionCategory = "unattributed";
  let confidence: AttributionConfidence = "low";
  let evidence = "No matching valid referral session within attribution window.";
  let referralSource: string | undefined;

  if (picked) {
    referralSource = picked.sourceDomain;
    if (params.ambiguousMatch) {
      category = "ai_assisted";
      confidence = "low";
      evidence = `Ambiguous match to ${picked.sourceDomain}; excluded from confirmed AI-attributed GMV.`;
    } else if (picked.classification === "confirmed_ai") {
      category = "ai_attributed";
      confidence = "high";
      evidence = `Matched first-party session (${picked.sessionId}) via ${model} within ${windowDays}-day window.`;
    } else if (picked.classification === "probable_ai") {
      category = "ai_assisted";
      confidence = "medium";
      evidence = `Probable AI UTM referral (${picked.sourceDomain}) matched via ${model}.`;
    } else if (picked.classification === "non_ai") {
      category = "non_ai";
      confidence = "high";
      evidence = `Matched non-AI referral (${picked.sourceDomain}).`;
    }
  }

  return {
    orderRef: params.orderRef,
    shopifyOrderId: params.shopifyOrderId,
    currency: params.currency.toUpperCase(),
    grossAmount: Math.max(0, Number(params.grossAmount) || 0),
    refundAmount: Math.max(0, Number(params.refundAmount) || 0),
    cancelled: Boolean(params.cancelled),
    paymentStatus: params.paymentStatus,
    category,
    confidence,
    evidence,
    referralSource,
    sessionId: picked?.sessionId,
    attributionModel: model,
    attributionWindowDays: windowDays,
    firstTouchAt: picked?.firstTouchAt,
    lastTouchAt: picked?.lastTouchAt,
    orderCreatedAt: params.orderCreatedAt,
    processedAt,
    productIds: params.productIds || [],
  };
}

/**
 * Computes financial metrics grouped strictly by currency.
 * Never sums INR and USD together without a verified exchange rate.
 */
export function computeFinancialMetricsByCurrency(
  orders: OrderAttributionRecord[],
  sessions: ReferralSessionRecord[]
) {
  const aiSessionsCount = sessions.filter(
    (s) => s.classification === "confirmed_ai" || s.classification === "probable_ai"
  ).length;

  const byCurrency: Record<
    string,
    {
      currency: string;
      aiAttributedGmvGross: number;
      aiAttributedGmvRefundAdjusted: number;
      aiAssistedGmvGross: number;
      aiAttributedOrders: number;
      unattributedOrderValue: number;
      avgOrderValue: number;
      conversionRatePct: number;
      bySource: Record<string, number>;
      byProduct: Record<string, number>;
    }
  > = {};

  for (const o of orders) {
    if (o.cancelled) continue;
    const c = o.currency.toUpperCase();
    if (!byCurrency[c]) {
      byCurrency[c] = {
        currency: c,
        aiAttributedGmvGross: 0,
        aiAttributedGmvRefundAdjusted: 0,
        aiAssistedGmvGross: 0,
        aiAttributedOrders: 0,
        unattributedOrderValue: 0,
        avgOrderValue: 0,
        conversionRatePct: 0,
        bySource: {},
        byProduct: {},
      };
    }

    const bucket = byCurrency[c];
    const net = Math.max(0, o.grossAmount - o.refundAmount);

    // Only HIGH/MEDIUM confidence confirmed ai_attributed counts as confirmed AI GMV
    if (o.category === "ai_attributed" && o.confidence !== "low") {
      bucket.aiAttributedGmvGross += o.grossAmount;
      bucket.aiAttributedGmvRefundAdjusted += net;
      bucket.aiAttributedOrders += 1;
      const src = o.referralSource || "unknown";
      bucket.bySource[src] = (bucket.bySource[src] || 0) + net;
      for (const pid of o.productIds) {
        bucket.byProduct[pid] = (bucket.byProduct[pid] || 0) + net;
      }
    } else if (o.category === "ai_assisted") {
      bucket.aiAssistedGmvGross += o.grossAmount;
    } else if (o.category === "unattributed") {
      bucket.unattributedOrderValue += o.grossAmount;
    }
  }

  for (const bucket of Object.values(byCurrency)) {
    bucket.avgOrderValue =
      bucket.aiAttributedOrders > 0
        ? Math.round(bucket.aiAttributedGmvGross / bucket.aiAttributedOrders)
        : 0;
    bucket.conversionRatePct =
      aiSessionsCount > 0
        ? Math.round((bucket.aiAttributedOrders / aiSessionsCount) * 1000) / 10
        : 0;
  }

  return {
    aiReferralSessionsCount: aiSessionsCount,
    currencies: Object.values(byCurrency),
  };
}
