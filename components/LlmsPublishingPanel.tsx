"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  RefreshCw,
} from "lucide-react";
import { StatusBadge } from "./UiPrimitives";
import { formatDateTime } from "@/lib/format";

interface LlmsState {
  content: string;
  enabled: boolean;
  includedProductsCount: number;
  excludedProductsCount: number;
  includedPoliciesCount: number;
  excludedPoliciesCount: number;
  includedFaqsCount: number;
  lastGeneratedAt: string | null;
}

export function LlmsPublishingPanel() {
  const [data, setData] = useState<LlmsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadLlms = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/llms", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLlms();
  }, []);

  const handleRegenerate = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/llms", { method: "POST" });
      const json = await res.json();
      if (res.ok) {
        setData(json);
        setShowPreview(true);
        flash(json.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const res = await fetch("/api/llms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !data.enabled }),
      });
      const json = await res.json();
      if (res.ok) {
        setData({ ...data, enabled: json.enabled });
        flash(json.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!data?.content) return;
    await navigator.clipboard.writeText(data.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!data?.content) return;
    const blob = new Blob([data.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "llms.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="flex h-24 items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-indigo-600" />
              Public `/llms.txt` Generation & Publishing
            </h2>
            <StatusBadge variant={data?.enabled ? "success" : "warning"}>
              {data?.enabled ? "Public (Live)" : "Disabled (404)"}
            </StatusBadge>
          </div>
          {data && (
            <p className="mt-1 text-xs text-slate-500">
              Hosted URL: <code className="font-mono-code text-slate-700">/llms.txt</code> • Last generated:{" "}
              {data.lastGeneratedAt ? formatDateTime(data.lastGeneratedAt) : "Never"}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleToggle}
            disabled={busy || !data}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              data?.enabled
                ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                : "bg-emerald-600 text-white hover:bg-emerald-700"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            {data?.enabled ? "Disable Public" : "Enable Public"}
          </button>
          <button
            onClick={handleRegenerate}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            Regenerate
          </button>
          <button
            onClick={() => setShowPreview((v) => !v)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {showPreview ? "Hide Preview" : "Preview"}
          </button>
          <button
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
          <button
            onClick={handleDownload}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Download
          </button>
          {data?.enabled && (
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
            >
              Open <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      {notice && (
        <div className="mx-5 mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {data && (
        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Approved Products</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">{data.includedProductsCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Excluded Products</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">{data.excludedProductsCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Approved Policies</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">{data.includedPoliciesCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Excluded Policies</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">{data.excludedPoliciesCount}</p>
          </div>
        </div>
      )}

      {showPreview && data && (
        <pre className="font-mono-code max-h-96 overflow-auto border-t border-slate-200 bg-slate-950 p-5 text-[12px] leading-relaxed text-emerald-100">
          {data.content}
        </pre>
      )}

      <p className="border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-[10px] text-slate-500">
        Shopify domain note: Serving directly on <code className="font-mono-code">my-test-kk7pxraw.myshopify.com/llms.txt</code> requires a Shopify App Proxy or reverse proxy pointing to this hosted <code className="font-mono-code">/llms.txt</code> endpoint (not configured yet).
      </p>
    </div>
  );
}
