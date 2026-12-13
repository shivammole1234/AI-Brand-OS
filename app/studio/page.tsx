"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  RefreshCw,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { ProductRecord } from "@/lib/types";
import { StatusBadge } from "@/components/UiPrimitives";
import { formatInr } from "@/lib/format";

export default function StudioPage() {
  const [tab, setTab] = useState<"jsonld" | "llms">("jsonld");
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [llmsContent, setLlmsContent] = useState("");
  const [indexedCount, setIndexedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [prodRes, llmsRes] = await Promise.all([
        fetch("/api/products", { cache: "no-store" }),
        fetch("/api/llms", { cache: "no-store" }),
      ]);
      const prodJson = await prodRes.json();
      const llmsJson = await llmsRes.json();
      const list: ProductRecord[] = prodJson.products || [];
      setProducts(list);
      if (!selectedId && list.length > 0) setSelectedId(list[0].id);
      setLlmsContent(llmsJson.content || "");
      setIndexedCount(llmsJson.indexedCount || 0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedProduct = products.find((p) => p.id === selectedId);

  const handleGenerate = async () => {
    if (!selectedProduct) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/products/${selectedProduct.id}/generate-fixes`, {
        method: "POST",
      });
      const json = await res.json();
      if (json.product) {
        setProducts((prev) => prev.map((p) => (p.id === json.product.id ? json.product : p)));
        if (json.llmsTxtContent) setLlmsContent(json.llmsTxtContent);
        flash(json.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePush = async () => {
    if (!selectedProduct) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/products/${selectedProduct.id}/push-shopify`, {
        method: "POST",
      });
      const json = await res.json();
      if (json.product) {
        setProducts((prev) => prev.map((p) => (p.id === json.product.id ? json.product : p)));
        flash(json.pushResult?.message || "Pushed to Shopify.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateLlms = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/llms", { method: "POST" });
      const json = await res.json();
      setLlmsContent(json.content || "");
      setIndexedCount(json.indexedCount || 0);
      flash(json.message || "Regenerated /llms.txt");
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const activeJsonLd =
    selectedProduct?.generatedJsonLd ||
    "// No JSON-LD generated yet for this SKU.\n// Click 'Generate JSON-LD & FAQs' to build Product + FAQPage + MerchantReturnPolicy schema.";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Fix & Schema Studio
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Generate machine-readable JSON-LD (Product + FAQPage + MerchantReturnPolicy) and manage your live `/llms.txt`.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1">
          <button
            onClick={() => setTab("jsonld")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === "jsonld" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" /> JSON-LD Schema
          </button>
          <button
            onClick={() => setTab("llms")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === "llms" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <FileText className="h-3.5 w-3.5" /> /llms.txt Manifest
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      ) : tab === "jsonld" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4">
            <h2 className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Select Product SKU
            </h2>
            <div className="mt-3 space-y-1.5">
              {products.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    selectedId === p.id
                      ? "border-indigo-300 bg-indigo-50/70"
                      : "border-transparent hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-900">{p.title}</span>
                    <span className="text-[11px] font-medium text-slate-500">
                      {formatInr(p.price)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <StatusBadge
                      variant={
                        p.schemaStatus === "optimized"
                          ? "success"
                          : p.schemaStatus === "partial"
                          ? "warning"
                          : "danger"
                      }
                    >
                      {p.schemaStatus}
                    </StatusBadge>
                    <StatusBadge variant={p.shopifyPushStatus === "synced" ? "indigo" : "neutral"}>
                      {p.shopifyPushStatus}
                    </StatusBadge>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-8 overflow-hidden flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {selectedProduct?.title}
                </h2>
                <p className="text-xs text-slate-500">
                  Combined `@graph`: Product + Offer (INR) + FAQPage + MerchantReturnPolicy
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleGenerate}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate JSON-LD & FAQs
                </button>
                <button
                  onClick={handlePush}
                  disabled={busy || !selectedProduct?.generatedJsonLd}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  Push to Shopify
                </button>
                <button
                  onClick={() => handleCopy(activeJsonLd)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
            <pre className="font-mono-code max-h-[540px] flex-1 overflow-auto bg-slate-950 p-5 text-[12px] leading-relaxed text-indigo-100">
              {activeJsonLd}
            </pre>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Live Machine-Readable `/llms.txt`
                </h2>
                <StatusBadge variant={indexedCount === products.length ? "success" : "warning"}>
                  {indexedCount}/{products.length} SKUs indexed
                </StatusBadge>
              </div>
              <p className="text-xs text-slate-500">
                Directly served at `/llms.txt` for OAI-SearchBot, Google-Extended, PerplexityBot, and ClaudeBot.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleRegenerateLlms}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                Index All SKUs & Regenerate
              </button>
              <button
                onClick={() => handleCopy(llmsContent)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </button>
              <a
                href="/llms.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Open Raw <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
          <pre className="font-mono-code max-h-[580px] overflow-auto bg-slate-950 p-5 text-[12px] leading-relaxed text-emerald-100">
            {llmsContent}
          </pre>
        </div>
      )}
    </div>
  );
}
