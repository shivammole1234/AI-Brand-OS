"use client";

import React, { useEffect, useState } from "react";
import { Activity, Bot, IndianRupee, Radio, RefreshCw } from "lucide-react";
import { AttributedOrder, BotTelemetryEvent, DailyBotMetric } from "@/lib/types";
import { BotCrawlChart } from "@/components/BotCrawlChart";
import { TelemetryV2Panel } from "@/components/TelemetryV2Panel";
import { StatusBadge } from "@/components/UiPrimitives";
import { formatDateTime, formatInr, formatRelativeTime } from "@/lib/format";

export default function TelemetryPage() {
  const [botEvents, setBotEvents] = useState<BotTelemetryEvent[]>([]);
  const [dailyBotMetrics, setDailyBotMetrics] = useState<DailyBotMetric[]>([]);
  const [orders, setOrders] = useState<AttributedOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [pinging, setPinging] = useState(false);

  const loadTelemetry = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/telemetry", { cache: "no-store" });
      const json = await res.json();
      setBotEvents(json.botEvents || []);
      setDailyBotMetrics(json.dailyBotMetrics || []);
      setOrders(json.orders || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTelemetry();
  }, []);

  const handleSimulatePing = async () => {
    setPinging(true);
    try {
      const res = await fetch("/api/telemetry", { method: "POST" });
      const json = await res.json();
      if (json.event) {
        setBotEvents((prev) => [json.event, ...prev]);
        setDailyBotMetrics(json.dailyBotMetrics || dailyBotMetrics);
      }
    } finally {
      setPinging(false);
    }
  };

  const totalRevenue = orders.reduce((acc, o) => acc + o.amountInr, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bot Telemetry & Attributed Orders
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track AI crawler hits (`OAI-SearchBot`, `Google-Extended`, `PerplexityBot`, `ClaudeBot`) and rupee (₹) orders.
          </p>
        </div>
        <button
          onClick={handleSimulatePing}
          disabled={pinging}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
        >
          <Radio className={`h-3.5 w-3.5 ${pinging ? "animate-pulse" : ""}`} />
          {pinging ? "Recording hit..." : "Simulate Live Bot Crawl"}
        </button>
      </div>

      <TelemetryV2Panel />

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      ) : (
        <>
          {/* Chart + Revenue Breakdown */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Activity className="h-4 w-4 text-indigo-600" /> 14-Day AI Bot Crawl Volume
                  </h2>
                  <p className="text-xs text-slate-500">Live hits recorded on `/llms.txt` and monitored endpoints</p>
                </div>
              </div>
              {dailyBotMetrics.length > 0 ? (
                <BotCrawlChart data={dailyBotMetrics} />
              ) : (
                <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
                  No historical crawl series yet — real hits on /llms.txt will appear in the log below.
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <IndianRupee className="h-4 w-4 text-emerald-600" /> Revenue by AI Assistant
              </h2>
              <p className="mt-1 text-2xl font-bold text-slate-900">{formatInr(totalRevenue)}</p>
              <p className="text-xs text-slate-500">Across {orders.length} attributed D2C orders</p>

              <div className="mt-5 space-y-3">
                {(["Gemini", "Perplexity", "ChatGPT Search", "Claude"] as const).map((src) => {
                  const sum = orders
                    .filter((o) => o.aiSource === src)
                    .reduce((acc, o) => acc + o.amountInr, 0);
                  const pct = totalRevenue > 0 ? Math.round((sum / totalRevenue) * 100) : 0;
                  return (
                    <div key={src}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{src}</span>
                        <span className="font-semibold text-slate-900">
                          {formatInr(sum)} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bot Event Log Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Bot className="h-4 w-4 text-slate-600" /> Recent Crawler Requests
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Crawler</th>
                    <th className="px-5 py-3">Path</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Latency</th>
                    <th className="px-5 py-3">Parsed</th>
                    <th className="px-5 py-3">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {botEvents.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-semibold text-slate-900">{ev.botName}</td>
                      <td className="font-mono-code px-5 py-3 text-slate-600">{ev.path}</td>
                      <td className="px-5 py-3">
                        <StatusBadge
                          variant={ev.statusCode === 200 ? "success" : "danger"}
                        >
                          {ev.statusCode}
                        </StatusBadge>
                      </td>
                      <td className="px-5 py-3 text-slate-600">{ev.latencyMs} ms</td>
                      <td className="px-5 py-3">
                        <StatusBadge variant={ev.parsedSuccessfully ? "indigo" : "warning"}>
                          {ev.parsedSuccessfully ? "Schema OK" : "Partial"}
                        </StatusBadge>
                      </td>
                      <td className="px-5 py-3 text-slate-500">{formatRelativeTime(ev.timestamp)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Attributed Orders Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                AI-Attributed D2C Orders (₹)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Order</th>
                    <th className="px-5 py-3">AI Source</th>
                    <th className="px-5 py-3">Product & Prompt</th>
                    <th className="px-5 py-3">Location</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Confidence</th>
                    <th className="px-5 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((order) => (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-semibold text-slate-900">{order.orderNumber}</td>
                      <td className="px-5 py-3">
                        <StatusBadge variant="indigo">{order.aiSource}</StatusBadge>
                      </td>
                      <td className="max-w-xs px-5 py-3">
                        <p className="truncate font-medium text-slate-900">{order.productTitle}</p>
                        <p className="truncate text-[11px] text-slate-500">
                          “{order.attributedPrompt}”
                        </p>
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {order.customerCity}, {order.customerState}
                      </td>
                      <td className="px-5 py-3 font-bold text-slate-900">
                        {formatInr(order.amountInr)}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge variant={order.confidence === "high" ? "success" : "neutral"}>
                          {order.confidence}
                        </StatusBadge>
                      </td>
                      <td className="px-5 py-3 text-slate-500">{formatDateTime(order.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
