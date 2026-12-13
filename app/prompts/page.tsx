"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  ExternalLink,
  Globe,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { PromptScenario, SimulationResult } from "@/lib/types";
import { StatusBadge } from "@/components/UiPrimitives";
import { formatRelativeTime } from "@/lib/format";

export default function PromptsPage() {
  const [prompts, setPrompts] = useState<PromptScenario[]>([]);
  const [simulations, setSimulations] = useState<SimulationResult[]>([]);
  const [products, setProducts] = useState<Array<{ id: string; title: string; price: number }>>([]);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add prompt form
  const [newQuery, setNewQuery] = useState("");
  const [newLang, setNewLang] = useState<"English" | "Hinglish">("Hinglish");
  const [newIntent, setNewIntent] = useState<"discovery" | "comparison" | "policy" | "purchase">("discovery");
  const [newProductId, setNewProductId] = useState("");
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/prompts", { cache: "no-store" });
      const json = await res.json();
      setPrompts(json.prompts || []);
      setSimulations(json.simulations || []);
      setProducts(json.products || []);
      setGeminiConfigured(Boolean(json.geminiConfigured));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRunPrompt = async (promptId: string) => {
    setRunningId(promptId);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/prompts/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptId, useSearchGrounding }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Simulation failed");
      if (json.simulation) {
        setSimulations((prev) => [json.simulation, ...prev]);
        setPrompts((prev) =>
          prev.map((p) => (p.id === promptId ? { ...p, lastRunAt: json.simulation.timestamp } : p))
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to run Gemini simulation");
    } finally {
      setRunningId(null);
    }
  };

  const handleAddAndRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuery.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/prompts/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: newQuery.trim(),
          language: newLang,
          intent: newIntent,
          targetProductId: newProductId || undefined,
          useSearchGrounding,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Simulation failed");
      if (json.simulation) {
        setSimulations((prev) => [json.simulation, ...prev]);
        await loadData();
        setNewQuery("");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to run Gemini simulation");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              AI Prompt Simulator
            </h1>
            <StatusBadge variant={geminiConfigured ? "success" : "indigo"}>
              {geminiConfigured ? "Gemini 3.5 Flash Lite + Google Search Live" : "Gemini Key Missing"}
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Test real English & Hinglish shopper prompts to detect competitor hijacks, cited URLs, and price/policy hallucinations.
          </p>
        </div>
      </div>

      {/* Add & Run Custom Prompt */}
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      <form
        onSubmit={handleAddAndRun}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            Simulate New Buyer Prompt
          </h2>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={useSearchGrounding}
              onChange={(e) => setUseSearchGrounding(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Google Search Grounding</span>
            <span className="text-[10px] text-slate-500">
              {useSearchGrounding ? "(Paid quota / auto-fallback)" : "(Free tier safe)"}
            </span>
          </label>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <input
            type="text"
            value={newQuery}
            onChange={(e) => setNewQuery(e.target.value)}
            placeholder="e.g. oily skin ke liye best saffron face wash under 800 India"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100 lg:col-span-5"
          />
          <select
            value={newLang}
            onChange={(e) => setNewLang(e.target.value as "English" | "Hinglish")}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 lg:col-span-2"
          >
            <option value="Hinglish">Hinglish</option>
            <option value="English">English</option>
          </select>
          <select
            value={newIntent}
            onChange={(e) =>
              setNewIntent(e.target.value as "discovery" | "comparison" | "policy" | "purchase")
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 lg:col-span-2"
          >
            <option value="discovery">Discovery</option>
            <option value="comparison">Comparison</option>
            <option value="purchase">Purchase</option>
            <option value="policy">Policy Check</option>
          </select>
          <select
            value={newProductId}
            onChange={(e) => setNewProductId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 lg:col-span-2"
          >
            <option value="">Any SKU</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title.slice(0, 28)}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={submitting || !newQuery.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 lg:col-span-1"
          >
            {submitting ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Run
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Saved Prompt Scenarios */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Tracked Buyer Prompts ({prompts.length})
          </h2>
          <p className="text-xs text-slate-500">Click run to check current AI visibility</p>

          {loading ? (
            <div className="flex h-40 items-center justify-center">
              <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {prompts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-indigo-200"
                >
                  <p className="text-xs font-medium text-slate-900">“{p.query}”</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge variant={p.language === "Hinglish" ? "indigo" : "neutral"}>
                        {p.language}
                      </StatusBadge>
                      <StatusBadge variant="neutral">{p.intent}</StatusBadge>
                    </div>
                    <button
                      onClick={() => handleRunPrompt(p.id)}
                      disabled={runningId === p.id}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-600 disabled:opacity-60"
                    >
                      {runningId === p.id ? (
                        <RefreshCw className="h-3 w-3 animate-spin" />
                      ) : (
                        <Play className="h-3 w-3" />
                      )}
                      {runningId === p.id ? "Running..." : "Run"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Simulation Results Feed */}
        <div className="space-y-4 lg:col-span-7">
          <h2 className="text-sm font-semibold text-slate-900">
            Grounded Simulation Results ({simulations.length})
          </h2>
          {simulations.map((sim) => (
            <div
              key={sim.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">“{sim.query}”</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Bot className="h-3 w-3" /> {sim.engine}
                    </span>
                    <span>•</span>
                    <span>{sim.language}</span>
                    <span>•</span>
                    <span>{formatRelativeTime(sim.timestamp)}</span>
                    <span>•</span>
                    <span className="capitalize">
                      {sim.mode === "live_gemini_grounded"
                        ? "Live grounded"
                        : sim.mode === "live_gemini_text"
                        ? "Live Gemini (No Search)"
                        : "Demo simulated"}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge variant={sim.brandMentioned ? "success" : "warning"}>
                    {sim.brandMentioned ? `Mentioned #${sim.rankPosition || 1}` : "Not Mentioned"}
                  </StatusBadge>
                  {sim.hallucinationDetected && (
                    <StatusBadge variant="danger">
                      <ShieldAlert className="h-3 w-3" /> {sim.hallucinationType.replace("_", " ")}
                    </StatusBadge>
                  )}
                </div>
              </div>

              <p className="mt-3 rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
                {sim.responseSnippet}
              </p>

              {sim.hallucinationDetected && sim.hallucinationDetails && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Hallucination Alert</p>
                    <p className="mt-0.5">{sim.hallucinationDetails}</p>
                  </div>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
                {sim.competitorHijacks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-slate-500">Competitor hijacks:</span>
                    {sim.competitorHijacks.map((c) => (
                      <span
                        key={c}
                        className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {sim.citedUrls.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <Globe className="h-3 w-3" /> Cited:
                  </span>
                  {sim.citedUrls.map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-indigo-600 hover:bg-indigo-50"
                    >
                      {src.domain}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  ))}
                </div>
              )}

              {sim.recommendedFix && (
                <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
                  <span className="font-semibold text-indigo-600">Recommended Fix:</span>{" "}
                  {sim.recommendedFix}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
