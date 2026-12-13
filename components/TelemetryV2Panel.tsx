"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Bot, IndianRupee, RefreshCw, Users } from "lucide-react";
import { StatusBadge } from "./UiPrimitives";

interface CrawlerMetricsRes {
  metrics: {
    totalObserved: number;
    verifiedCount: number;
    unverifiedCount: number;
    suspectedSpoofedCount: number;
    lastObservedAt: string | null;
    byCrawler: Record<string, number>;
    bySource: Record<string, number>;
  };
  coverageNote: string;
}

interface ReferralMetricsRes {
  totalSessions: number;
  confirmedAi: number;
  probableAi: number;
  unknown: number;
  nonAi: number;
}

interface CurrencyBucket {
  currency: string;
  aiAttributedGmvGross: number;
  aiAttributedGmvRefundAdjusted: number;
  aiAssistedGmvGross: number;
  aiAttributedOrders: number;
  unattributedOrderValue: number;
  avgOrderValue: number;
  conversionRatePct: number;
}

interface AttributionRes {
  attributionModel: string;
  attributionWindowDays: number;
  retentionDays: number;
  financials: {
    aiReferralSessionsCount: number;
    currencies: CurrencyBucket[];
  };
  records: Array<{
    orderRef: string;
    currency: string;
    grossAmount: number;
    refundAmount: number;
    cancelled: boolean;
    category: string;
    confidence: string;
    referralSource?: string;
    evidence: string;
  }>;
  privacyNote: string;
}

export function TelemetryV2Panel() {
  const [crawlers, setCrawlers] = useState<CrawlerMetricsRes | null>(null);
  const [referrals, setReferrals] = useState<ReferralMetricsRes | null>(null);
  const [attr, setAttr] = useState<AttributionRes | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cRes, rRes, aRes] = await Promise.all([
        fetch("/api/telemetry/crawlers", { cache: "no-store" }),
        fetch("/api/telemetry/referrals", { cache: "no-store" }),
        fetch("/api/telemetry/attribution", { cache: "no-store" }),
      ]);
      if (cRes.ok) setCrawlers(await cRes.json());
      if (rRes.ok) setReferrals(await rRes.json());
      if (aRes.ok) setAttr(await aRes.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  if (loading && !crawlers) {
    return (
      <div className="flex h-24 items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Separate Systems Banner */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* A. AI Crawler Telemetry */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Bot className="h-4 w-4 text-indigo-600" /> AI Crawler Telemetry
            </h2>
            <StatusBadge variant="neutral">Bots Only</StatusBadge>
          </div>
          {crawlers && (
            <>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-slate-50 p-2">
                  <p className="text-[10px] text-slate-500">Observed</p>
                  <p className="font-bold text-slate-900">{crawlers.metrics.totalObserved}</p>
                </div>
                <div className="rounded-lg bg-emerald-50 p-2">
                  <p className="text-[10px] text-emerald-700">IP Verified</p>
                  <p className="font-bold text-emerald-900">{crawlers.metrics.verifiedCount}</p>
                </div>
                <div className="rounded-lg bg-amber-50 p-2">
                  <p className="text-[10px] text-amber-700">Unverified</p>
                  <p className="font-bold text-amber-900">{crawlers.metrics.unverifiedCount}</p>
                </div>
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-[10px] text-slate-500">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                {crawlers.coverageNote}
              </p>
            </>
          )}
        </div>

        {/* B. Human AI Referral Sessions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-emerald-600" /> Human AI Referrals
            </h2>
            <StatusBadge variant="success">Sessions Only</StatusBadge>
          </div>
          {referrals && (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-emerald-50 p-2">
                  <p className="text-[10px] text-emerald-700">Confirmed AI</p>
                  <p className="font-bold text-emerald-900">{referrals.confirmedAi}</p>
                </div>
                <div className="rounded-lg bg-indigo-50 p-2">
                  <p className="text-[10px] text-indigo-700">Probable AI</p>
                  <p className="font-bold text-indigo-900">{referrals.probableAi}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-2">
                  <p className="text-[10px] text-slate-500">Unknown Source</p>
                  <p className="font-bold text-slate-900">{referrals.unknown}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-2">
                  <p className="text-[10px] text-slate-500">Non-AI</p>
                  <p className="font-bold text-slate-900">{referrals.nonAi}</p>
                </div>
              </div>
              <p className="mt-2.5 text-[10px] text-slate-500">
                Crawler user-agents are strictly excluded from human sessions.
              </p>
            </>
          )}
        </div>

        {/* C. Revenue Attribution (Currency Separated) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <IndianRupee className="h-4 w-4 text-emerald-600" /> Order Attribution
            </h2>
            <StatusBadge variant="indigo">
              {attr?.attributionModel || "last_touch"} ({attr?.attributionWindowDays || 7}d)
            </StatusBadge>
          </div>
          {attr && attr.financials.currencies.length === 0 ? (
            <p className="mt-4 text-xs text-slate-400">
              No webhook-verified Shopify orders attributed yet. Currencies are never mixed.
            </p>
          ) : (
            <div className="mt-3 space-y-2 text-xs">
              {attr?.financials.currencies.map((b) => (
                <div key={b.currency} className="rounded-lg bg-slate-50 p-2.5">
                  <p className="font-semibold text-slate-900">
                    {b.currency} Gross: {b.aiAttributedGmvGross.toLocaleString("en-IN")} | Net:{" "}
                    {b.aiAttributedGmvRefundAdjusted.toLocaleString("en-IN")}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {b.aiAttributedOrders} confirmed order(s) • AOV {b.avgOrderValue} • Conv {b.conversionRatePct}%
                  </p>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2.5 text-[10px] text-slate-500">{attr?.privacyNote}</p>
        </div>
      </div>
    </div>
  );
}
