"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Play,
  Plus,
  Radar,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  DiscoveryCompetitor,
  DiscoveryMetrics,
  DiscoveryObservation,
  DiscoveryPrompt,
  DiscoveryPromptCategory,
} from "@/lib/types";
import { KpiCard, StatusBadge } from "@/components/UiPrimitives";
import { formatDateTime, formatRelativeTime } from "@/lib/format";

interface ProviderInfo {
  id: string;
  name: string;
  supported: boolean;
  note: string;
}

export default function DiscoveryPage() {
  const [metrics, setMetrics] = useState<DiscoveryMetrics | null>(null);
  const [prompts, setPrompts] = useState<DiscoveryPrompt[]>([]);
  const [competitors, setCompetitors] = useState<DiscoveryCompetitor[]>([]);
  const [observations, setObservations] = useState<DiscoveryObservation[]>([]);
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [products, setProducts] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedObsId, setSelectedObsId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [providerFilter, setProviderFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [competitorFilter, setCompetitorFilter] = useState("");

  // New prompt form
  const [newPromptText, setNewPromptText] = useState("");
  const [newPromptCat, setNewPromptCat] = useState<DiscoveryPromptCategory>("brand");
  const [newPromptProductId, setNewPromptProductId] = useState("");

  // New competitor form
  const [newCompName, setNewCompName] = useState("");
  const [newCompUrl, setNewCompUrl] = useState("");

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (providerFilter) qs.set("provider", providerFilter);
      if (categoryFilter) qs.set("category", categoryFilter);
      if (competitorFilter) qs.set("competitor", competitorFilter);
      const res = await fetch(`/api/discovery?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setMetrics(json.metrics);
        setPrompts(json.prompts || []);
        setCompetitors(json.competitors || []);
        setObservations(json.observations || []);
        setProviders(json.providers || []);
        setProducts(json.products || []);
        if (!selectedObsId && json.observations?.length > 0) {
          setSelectedObsId(json.observations[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [providerFilter, categoryFilter, competitorFilter, selectedObsId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromptText.trim()) return;
    const res = await fetch("/api/discovery/prompts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: newPromptText.trim(),
        category: newPromptCat,
        targetProductId: newPromptProductId || undefined,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setNewPromptText("");
      flash(json.message);
      loadData();
    } else {
      flash(json.error || "Failed to add prompt");
    }
  };

  const handleRunPrompt = async (promptId: string) => {
    setRunningId(promptId);
    try {
      const res = await fetch("/api/discovery/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptId }),
      });
      const json = await res.json();
      if (res.ok && json.observation) {
        setSelectedObsId(json.observation.id);
        flash(json.message);
        await loadData();
      } else {
        flash(json.error || "Run failed");
      }
    } finally {
      setRunningId(null);
    }
  };

  const handleAddCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompName.trim()) return;
    const res = await fetch("/api/discovery/competitors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCompName.trim(), websiteUrl: newCompUrl.trim() }),
    });
    const json = await res.json();
    if (res.ok) {
      setNewCompName("");
      setNewCompUrl("");
      flash(json.message);
      loadData();
    } else {
      flash(json.error || "Failed to add competitor");
    }
  };

  const handleDeleteCompetitor = async (id: string) => {
    await fetch(`/api/discovery/competitors?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    loadData();
  };

  const selectedObs = observations.find((o) => o.id === selectedObsId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Radar className="h-6 w-6 text-indigo-600" />
            AI Discovery Monitoring
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track manual monitoring runs, brand/product mentions, official citations, competitor co-occurrence, and accuracy.
          </p>
        </div>
        <button
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-medium text-indigo-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {metrics && metrics.sampleSizeWarning && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Small sample size ({metrics.successfulRuns} successful run{metrics.successfulRuns === 1 ? "" : "s"}). Rates reflect only recorded API responses and are <strong>not</strong> statistically conclusive across all AI platforms.
          </span>
        </div>
      )}

      {/* Metrics */}
      {metrics && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Brand Mention Rate"
            value={`${metrics.brandMentionRate.percentage}%`}
            subtext={`${metrics.brandMentionRate.numerator} / ${metrics.brandMentionRate.denominator} successful runs`}
            icon={<Radar className="h-4 w-4" />}
            accent="indigo"
          />
          <KpiCard
            label="Product Mention Rate"
            value={`${metrics.productMentionRate.percentage}%`}
            subtext={`${metrics.productMentionRate.numerator} / ${metrics.productMentionRate.denominator} successful runs`}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accent="emerald"
          />
          <KpiCard
            label="Official Citation Rate"
            value={`${metrics.officialCitationRate.percentage}%`}
            subtext={`${metrics.officialCitationRate.numerator} / ${metrics.officialCitationRate.denominator} successful runs`}
            icon={<ExternalLink className="h-4 w-4" />}
            accent="indigo"
          />
          <KpiCard
            label="Competitor / Claims"
            value={`${metrics.competitorMentionRate.percentage}%`}
            subtext={`${metrics.productAccuracyWarningsCount} accuracy warn • ${metrics.unsupportedClaimsCount} unsupported`}
            icon={<ShieldAlert className="h-4 w-4" />}
            accent={metrics.unsupportedClaimsCount > 0 ? "rose" : "amber"}
          />
        </div>
      )}

      {/* Provider Support */}
      <div className="flex flex-wrap gap-2">
        {providers.map((p) => (
          <StatusBadge key={p.id} variant={p.supported ? "success" : "neutral"}>
            {p.name}: {p.supported ? "API Supported" : "Unsupported"}
          </StatusBadge>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <select
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
        >
          <option value="">All Providers</option>
          <option value="groq">Groq</option>
          <option value="openrouter">OpenRouter</option>
          <option value="gemini">Gemini</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
        >
          <option value="">All Categories</option>
          <option value="brand">Brand</option>
          <option value="product">Product</option>
          <option value="category">Category</option>
          <option value="competitor_comparison">Comparison</option>
          <option value="custom">Custom</option>
        </select>
        <select
          value={competitorFilter}
          onChange={(e) => setCompetitorFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
        >
          <option value="">All Competitors</option>
          {competitors.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Prompts + Competitors */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="text-sm font-semibold text-slate-900">
              Monitoring Prompts ({prompts.length})
            </h2>
            <form onSubmit={handleAddPrompt} className="mt-3 space-y-2">
              <input
                value={newPromptText}
                onChange={(e) => setNewPromptText(e.target.value)}
                placeholder="e.g. Which Indian skincare brands offer everyday face serums?"
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
              />
              <div className="flex gap-2">
                <select
                  value={newPromptCat}
                  onChange={(e) => setNewPromptCat(e.target.value as DiscoveryPromptCategory)}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                >
                  <option value="brand">Brand</option>
                  <option value="product">Product</option>
                  <option value="category">Category</option>
                  <option value="competitor_comparison">Comparison</option>
                  <option value="custom">Custom</option>
                </select>
                <select
                  value={newPromptProductId}
                  onChange={(e) => setNewPromptProductId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                >
                  <option value="">Any Product</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title.slice(0, 28)}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </form>

            <div className="mt-4 space-y-2">
              {prompts.length === 0 ? (
                <p className="text-xs text-slate-400">No monitoring prompts added yet.</p>
              ) : (
                prompts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <p className="text-xs font-medium text-slate-900">“{p.text}”</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-500">
                        {p.category} • {formatRelativeTime(p.lastRunAt)}
                      </span>
                      <button
                        onClick={() => handleRunPrompt(p.id)}
                        disabled={runningId === p.id}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-600 disabled:opacity-50"
                      >
                        {runningId === p.id ? (
                          <RefreshCw className="h-3 w-3 animate-spin" />
                        ) : (
                          <Play className="h-3 w-3" />
                        )}
                        Run
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Competitor Tracker */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="text-sm font-semibold text-slate-900">
              Tracked Competitors ({competitors.length})
            </h2>
            <form onSubmit={handleAddCompetitor} className="mt-3 space-y-2">
              <div className="flex gap-2">
                <input
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  placeholder="Brand name"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                />
                <input
                  value={newCompUrl}
                  onChange={(e) => setNewCompUrl(e.target.value)}
                  placeholder="https://... (optional)"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white"
                >
                  Add
                </button>
              </div>
            </form>
            <div className="mt-3 space-y-1.5">
              {competitors.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    {c.websiteUrl && (
                      <p className="text-[10px] text-slate-500">{c.websiteUrl}</p>
                    )}
                  </div>
                  <button
                    onClick={() => handleDeleteCompetitor(c.id)}
                    className="rounded p-1 text-rose-500 hover:bg-rose-50"
                    aria-label="Remove competitor"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Observation History + Detail */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="text-sm font-semibold text-slate-900">
              Recent Monitoring Runs ({observations.length})
            </h2>
            {observations.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                No monitoring runs recorded yet. Add a prompt and click Run.
              </p>
            ) : (
              <div className="mt-3 max-h-60 space-y-2 overflow-auto">
                {observations.map((obs) => (
                  <button
                    key={obs.id}
                    onClick={() => setSelectedObsId(obs.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      selectedObsId === obs.id
                        ? "border-indigo-300 bg-indigo-50/70"
                        : "border-slate-100 hover:bg-slate-50"
                    }`}
                  >
                    <p className="truncate text-xs font-semibold text-slate-900">
                      “{obs.promptText}”
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                      <StatusBadge variant={obs.status === "succeeded" ? "success" : "danger"}>
                        {obs.status}
                      </StatusBadge>
                      <span>{obs.provider} / {obs.model}</span>
                      <span>• {formatRelativeTime(obs.executedAt)}</span>
                      {obs.brandMentioned && <StatusBadge variant="indigo">Brand cited</StatusBadge>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedObs && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    “{selectedObs.promptText}”
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {selectedObs.provider} • {selectedObs.model} • {selectedObs.queryMethod} •{" "}
                    {formatDateTime(selectedObs.executedAt)}
                  </p>
                </div>
                <StatusBadge variant={selectedObs.status === "succeeded" ? "success" : "danger"}>
                  {selectedObs.status}
                </StatusBadge>
              </div>

              {selectedObs.error ? (
                <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
                  {selectedObs.error}
                </p>
              ) : (
                <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-800">
                  {selectedObs.rawResponse}
                </pre>
              )}

              <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="font-semibold text-slate-900">Mentions</p>
                  <p className="mt-1 text-slate-600">
                    Brand: {selectedObs.brandMentioned ? `Yes (order #${selectedObs.brandMentionOrder ?? "—"})` : "No"}
                  </p>
                  <p className="text-slate-600">
                    Products: {selectedObs.mentionedProducts.map((p) => p.title).join(", ") || "None"}
                  </p>
                  <p className="text-slate-600">
                    Competitors: {selectedObs.mentionedCompetitors.join(", ") || "None"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="font-semibold text-slate-900">
                    Citations ({selectedObs.citationAvailability})
                  </p>
                  {selectedObs.citations.length === 0 ? (
                    <p className="mt-1 text-slate-400">
                      No citations returned by this provider.
                    </p>
                  ) : (
                    <ul className="mt-1 space-y-1">
                      {selectedObs.citations.map((c, i) => (
                        <li key={i} className="truncate">
                          <span className="font-medium uppercase text-[10px] text-indigo-600">
                            [{c.classification}]
                          </span>{" "}
                          <a href={c.url} target="_blank" rel="noopener noreferrer" className="underline">
                            {c.domain}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {(selectedObs.productAccuracyWarnings.length > 0 ||
                selectedObs.unsupportedClaims.length > 0) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  {selectedObs.productAccuracyWarnings.map((w, i) => (
                    <p key={i}>• Accuracy: {w}</p>
                  ))}
                  {selectedObs.unsupportedClaims.map((u, i) => (
                    <p key={i} className="text-rose-700">• Claim Alert: {u}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
