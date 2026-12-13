"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  IndianRupee,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  AttributedOrder,
  BrandSettings,
  DailyBotMetric,
  DashboardSummary,
  ProductRecord,
  SimulationResult,
} from "@/lib/types";
import { KpiCard, ScoreRing, StatusBadge } from "@/components/UiPrimitives";
import { BotCrawlChart } from "@/components/BotCrawlChart";
import { formatInr, formatRelativeTime } from "@/lib/format";

interface DashboardResponse {
  summary: DashboardSummary;
  settings: BrandSettings;
  recentSimulations: SimulationResult[];
  topPriorityProducts: ProductRecord[];
  dailyBotMetrics: DailyBotMetric[];
  recentOrders: AttributedOrder[];
  lastUpdatedAt: string;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        Failed to load dashboard data. Try refreshing the page.
      </div>
    );
  }

  const { summary, settings, recentSimulations, topPriorityProducts, dailyBotMetrics, recentOrders } = data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              AI Discovery Command Center
            </h1>
            <StatusBadge variant={settings.geminiConfigured ? "success" : "indigo"}>
              {settings.geminiConfigured ? "Live Gemini Grounding" : "Demo Mode (No API Key)"}
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Monitoring AI visibility, price/policy accuracy, bot crawls, and ₹ orders for{" "}
            <span className="font-medium text-slate-700">{settings.brandName}</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            href="/prompts"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Run AI Prompt Audit
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="AI Readiness Score"
          value={`${summary.aiReadinessScore}/100`}
          subtext={`${summary.optimizedProductsCount} of ${summary.totalProductsCount} SKUs fully optimized`}
          trend={{ text: summary.aiReadinessScore >= 75 ? "Healthy" : "Needs fixes", positive: summary.aiReadinessScore >= 75 }}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accent={summary.aiReadinessScore >= 75 ? "emerald" : "amber"}
        />
        <KpiCard
          label="Share of AI Voice"
          value={`${summary.shareOfAiVoice}%`}
          subtext={`Competitor hijack rate: ${summary.competitorHijackRate}%`}
          trend={{ text: `+${summary.shareOfVoiceChange}%`, positive: true }}
          icon={<TrendingUp className="h-4 w-4" />}
          accent="indigo"
        />
        <KpiCard
          label="Active Hallucinations"
          value={String(summary.activeHallucinations)}
          subtext="Price, spec, or policy mismatches detected"
          trend={{ text: summary.activeHallucinations > 0 ? "Action needed" : "Clean", positive: summary.activeHallucinations === 0 }}
          icon={<ShieldAlert className="h-4 w-4" />}
          accent={summary.activeHallucinations > 0 ? "rose" : "emerald"}
        />
        <KpiCard
          label="AI-Attributed Revenue"
          value={formatInr(summary.aiAttributedRevenueInr)}
          subtext={`${summary.aiAttributedOrdersCount} orders • AOV ${formatInr(summary.avgOrderValueInr)}`}
          trend={{ text: `+${summary.botCrawlGrowth}% crawls`, positive: true }}
          icon={<IndianRupee className="h-4 w-4" />}
          accent="emerald"
        />
      </div>

      {/* Middle Row: Chart + Priority Fixes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                AI Bot Crawler Activity (14 Days)
              </h2>
              <p className="text-xs text-slate-500">
                {summary.totalBotCrawls14d.toLocaleString("en-IN")} total verified bot hits (+{summary.botCrawlGrowth}% WoW)
              </p>
            </div>
            <Link
              href="/telemetry"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              View logs <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <BotCrawlChart data={dailyBotMetrics} />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Priority SKU Fixes</h2>
              <p className="text-xs text-slate-500">Lowest AI readability products</p>
            </div>
            <Link
              href="/catalog"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              All SKUs <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="space-y-3">
            {topPriorityProducts.map((product) => (
              <Link
                key={product.id}
                href="/catalog"
                className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 transition hover:border-indigo-200 hover:bg-indigo-50/30"
              >
                <ScoreRing score={product.aiReadabilityScore} size={42} strokeWidth={4} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-900">{product.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {formatInr(product.price)} • {product.issues.length} issue{product.issues.length !== 1 ? "s" : ""}
                  </p>
                </div>
                {product.hallucinationRisk === "high" && (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                )}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Simulations + Recent Attributed Orders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recent AI Prompt Checks</h2>
              <p className="text-xs text-slate-500">English & Hinglish buyer simulations</p>
            </div>
            <Link
              href="/prompts"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Open simulator <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentSimulations.map((sim) => (
              <div key={sim.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium text-slate-900">“{sim.query}”</p>
                  <StatusBadge
                    variant={
                      sim.hallucinationDetected
                        ? "danger"
                        : sim.brandMentioned
                        ? "success"
                        : "warning"
                    }
                  >
                    {sim.hallucinationDetected
                      ? "Hallucination"
                      : sim.brandMentioned
                      ? `Rank #${sim.rankPosition || 1}`
                      : "Missed"}
                  </StatusBadge>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Bot className="h-3 w-3" /> {sim.engine}
                  </span>
                  <span>•</span>
                  <span>{sim.language}</span>
                  <span>•</span>
                  <span>{formatRelativeTime(sim.timestamp)}</span>
                  {sim.competitorHijacks.length > 0 && (
                    <>
                      <span>•</span>
                      <span className="text-amber-700">
                        Hijack: {sim.competitorHijacks.slice(0, 2).join(", ")}
                      </span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recent AI-Attributed Orders</h2>
              <p className="text-xs text-slate-500">Direct D2C conversions from AI assistants</p>
            </div>
            <Link
              href="/telemetry"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              All orders <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentOrders.map((order) => (
              <div key={order.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">{order.orderNumber}</span>
                    <StatusBadge variant="indigo">{order.aiSource}</StatusBadge>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-600">{order.productTitle}</p>
                  <p className="text-[11px] text-slate-400">
                    {order.customerCity}, {order.customerState} • {formatRelativeTime(order.createdAt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-900">{formatInr(order.amountInr)}</p>
                  <p className="text-[10px] capitalize text-emerald-600">{order.status}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
