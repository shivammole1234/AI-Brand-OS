"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Search,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { ProductRecord } from "@/lib/types";
import { ScoreRing, StatusBadge } from "@/components/UiPrimitives";
import { formatInr, formatRelativeTime } from "@/lib/format";

export default function CatalogPage() {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [auditingAll, setAuditingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "needs_fix" | "optimized">("all");
  const [toast, setToast] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4500);
  };

  const loadProducts = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/products", { cache: "no-store" });
      const json = await res.json();
      setProducts(json.products || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleAuditAll = async () => {
    setAuditingAll(true);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      await loadProducts();
      showToast(json.message || "Synced live Shopify catalog.");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Live sync failed", "error");
    } finally {
      setAuditingAll(false);
    }
  };

  const handleGenerateFixes = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/products/${id}/generate-fixes`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setProducts((prev) => prev.map((p) => (p.id === id ? json.product : p)));
      setExpandedId(id);
      showToast(json.message);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to generate fixes", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handlePushShopify = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/products/${id}/push-shopify`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setProducts((prev) => prev.map((p) => (p.id === id ? json.product : p)));
      showToast(
        json.pushResult?.message || "Pushed to Shopify.",
        json.pushResult?.success ? "success" : "error"
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Shopify push failed", "error");
    } finally {
      setBusyId(null);
    }
  };

  const filtered = products.filter((p) => {
    const matchesQuery =
      !query.trim() ||
      p.title.toLowerCase().includes(query.toLowerCase()) ||
      p.sku.toLowerCase().includes(query.toLowerCase()) ||
      p.category.toLowerCase().includes(query.toLowerCase());
    const matchesFilter =
      filter === "all" ||
      (filter === "optimized" && p.schemaStatus === "optimized") ||
      (filter === "needs_fix" && p.schemaStatus !== "optimized");
    return matchesQuery && matchesFilter;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Catalog & AI Readability Audit
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Inspect SKU-level JSON-LD, FAQPage capsules, /llms.txt indexing, and push fixes to Shopify.
          </p>
        </div>
        <button
          onClick={handleAuditAll}
          disabled={auditingAll}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${auditingAll ? "animate-spin" : ""}`} />
          {auditingAll ? "Syncing..." : "Sync Live Shopify"}
        </button>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, SKU, or category..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>
        <div className="flex items-center gap-2">
          {(
            [
              { id: "all", label: `All (${products.length})` },
              {
                id: "needs_fix",
                label: `Needs Fix (${products.filter((p) => p.schemaStatus !== "optimized").length})`,
              },
              {
                id: "optimized",
                label: `Optimized (${products.filter((p) => p.schemaStatus === "optimized").length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filter === tab.id
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Product List */}
      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((product) => {
            const expanded = expandedId === product.id;
            const isBusy = busyId === product.id;

            return (
              <div
                key={product.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-slate-300"
              >
                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4 min-w-0">
                    <ScoreRing score={product.aiReadabilityScore} size={50} strokeWidth={5} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{product.title}</h3>
                        <StatusBadge
                          variant={
                            product.schemaStatus === "optimized"
                              ? "success"
                              : product.schemaStatus === "partial"
                              ? "warning"
                              : "danger"
                          }
                        >
                          Schema: {product.schemaStatus}
                        </StatusBadge>
                        {!product.llmsIndexed && (
                          <StatusBadge variant="danger">Not in /llms.txt</StatusBadge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatInr(product.price)}{" "}
                        {product.compareAtPrice && (
                          <span className="line-through text-slate-400">
                            {formatInr(product.compareAtPrice)}
                          </span>
                        )}{" "}
                        • SKU: {product.sku} • {product.category} • {product.aiCitationsCount} AI citations
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/knowledge/${product.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Knowledge
                    </Link>
                    <button
                      onClick={() => handleGenerateFixes(product.id)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {isBusy ? "Working..." : "Auto-Fix"}
                    </button>
                    <button
                      onClick={() => handlePushShopify(product.id)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <UploadCloud className="h-3.5 w-3.5" />
                      {product.shopifyPushStatus === "synced" ? "Re-Push Shopify" : "Push Shopify"}
                    </button>
                    <button
                      onClick={() => setExpandedId(expanded ? null : product.id)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
                      aria-label="Toggle details"
                    >
                      {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-slate-100 bg-slate-50/70 p-4 sm:p-5">
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Detected Audit Issues ({product.issues.length})
                        </h4>
                        {product.issues.length === 0 ? (
                          <div className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" />
                            All AI readiness checks passed for this SKU.
                          </div>
                        ) : (
                          <div className="mt-2 space-y-2">
                            {product.issues.map((iss) => (
                              <div
                                key={iss.id}
                                className="rounded-xl border border-slate-200 bg-white p-3"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-900">
                                    {iss.title}
                                  </span>
                                  <StatusBadge
                                    variant={
                                      iss.severity === "critical"
                                        ? "danger"
                                        : iss.severity === "warning"
                                        ? "warning"
                                        : "indigo"
                                    }
                                  >
                                    {iss.severity}
                                  </StatusBadge>
                                </div>
                                <p className="mt-1 text-xs text-slate-600">{iss.description}</p>
                                <p className="mt-1 text-[11px] font-medium text-indigo-600">
                                  Impact: {iss.impact}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          AI-Readable FAQ Capsules ({product.faqs.length})
                        </h4>
                        {product.faqs.length === 0 ? (
                          <div className="mt-2 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-xs text-slate-500">
                            No FAQ capsules generated yet. Click <strong>Auto-Fix</strong> to generate English & Hinglish Q&As + JSON-LD.
                          </div>
                        ) : (
                          <div className="mt-2 space-y-2">
                            {product.faqs.map((faq, i) => (
                              <div
                                key={i}
                                className="rounded-xl border border-slate-200 bg-white p-3"
                              >
                                <p className="text-xs font-semibold text-slate-900">
                                  Q: {faq.question}
                                </p>
                                <p className="mt-1 text-xs text-slate-600">{faq.answer}</p>
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="mt-3 text-[11px] text-slate-400">
                          Last Shopify push: {formatRelativeTime(product.lastPushedAt)} • Status:{" "}
                          <span className="capitalize font-medium text-slate-600">
                            {product.shopifyPushStatus}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
