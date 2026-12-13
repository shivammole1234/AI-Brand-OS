"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Download, FileSpreadsheet, RefreshCw } from "lucide-react";
import { StatusBadge } from "./UiPrimitives";
import { formatDateTime } from "@/lib/format";

interface FeedSummary {
  totalProductsConsidered: number;
  exportableRecords: number;
  blockedRecords: number;
  excludedUnapprovedRecords: number;
  warningsCount: number;
  errorsCount: number;
  valid: boolean;
  issues: Array<{
    productId: string;
    field: string;
    severity: "error" | "warning";
    message: string;
  }>;
}

interface FeedData {
  format: string;
  schemaVersion: string;
  content: string;
  generatedAt: string;
  marketEligibilityWarning?: string;
  summary: FeedSummary;
}

export function FeedExportersPanel() {
  const [google, setGoogle] = useState<FeedData | null>(null);
  const [openai, setOpenai] = useState<FeedData | null>(null);
  const [googleFormat, setGoogleFormat] = useState<"tsv" | "csv">("tsv");
  const [showGooglePreview, setShowGooglePreview] = useState(false);
  const [showOpenAiPreview, setShowOpenAiPreview] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadFeeds = async (fmt: "tsv" | "csv" = googleFormat) => {
    setLoading(true);
    try {
      const [gRes, oRes] = await Promise.all([
        fetch(`/api/feeds/google?format=${fmt}`, { cache: "no-store" }),
        fetch("/api/feeds/openai", { cache: "no-store" }),
      ]);
      if (gRes.ok) setGoogle(await gRes.json());
      if (oRes.ok) setOpenai(await oRes.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeeds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Google Merchant Center Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
                Google Merchant Center Feed
              </h2>
              {google && (
                <StatusBadge variant={google.summary.valid ? "success" : "warning"}>
                  {google.summary.valid ? "Ready to export" : "0 exportable / issues"}
                </StatusBadge>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {google?.schemaVersion || "IN / INR"} • Last generated:{" "}
              {google ? formatDateTime(google.generatedAt) : "—"}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={googleFormat}
              onChange={(e) => {
                const next = e.target.value as "tsv" | "csv";
                setGoogleFormat(next);
                loadFeeds(next);
              }}
              className="rounded-md border border-slate-200 px-2 py-1 text-[11px]"
            >
              <option value="tsv">TSV</option>
              <option value="csv">CSV</option>
            </select>
            <button
              onClick={() => loadFeeds()}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Validate
            </button>
            <a
              href={`/api/feeds/google?format=${googleFormat}&download=1`}
              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
            >
              <Download className="h-3 w-3" /> Download
            </a>
          </div>
        </div>

        {google && (
          <div className="space-y-3 p-5">
            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">Exportable</p>
                <p className="font-bold text-slate-900">{google.summary.exportableRecords}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">Blocked</p>
                <p className="font-bold text-rose-700">{google.summary.blockedRecords}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">Unapproved</p>
                <p className="font-bold text-amber-700">{google.summary.excludedUnapprovedRecords}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">Warnings</p>
                <p className="font-bold text-slate-700">{google.summary.warningsCount}</p>
              </div>
            </div>
            <button
              onClick={() => setShowGooglePreview((v) => !v)}
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              {showGooglePreview ? "Hide Feed Preview" : "Show Feed Preview"}
            </button>
            {showGooglePreview && (
              <pre className="font-mono-code max-h-48 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-indigo-100">
                {google.content || "(empty)"}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* OpenAI Product Discovery Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                OpenAI Product Discovery (JSONL)
              </h2>
              <StatusBadge variant="warning">Local export only</StatusBadge>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {openai?.schemaVersion || "Stable schema"} • Last generated:{" "}
              {openai ? formatDateTime(openai.generatedAt) : "—"}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => loadFeeds()}
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Validate
            </button>
            <a
              href="/api/feeds/openai?download=1"
              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
            >
              <Download className="h-3 w-3" /> Download JSONL
            </a>
          </div>
        </div>

        {openai && (
          <div className="space-y-3 p-5">
            {openai.marketEligibilityWarning && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>{openai.marketEligibilityWarning}</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">Exportable</p>
                <p className="font-bold text-slate-900">{openai.summary.exportableRecords}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">Blocked</p>
                <p className="font-bold text-rose-700">{openai.summary.blockedRecords}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">Unapproved</p>
                <p className="font-bold text-amber-700">{openai.summary.excludedUnapprovedRecords}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">Warnings</p>
                <p className="font-bold text-slate-700">{openai.summary.warningsCount}</p>
              </div>
            </div>
            <button
              onClick={() => setShowOpenAiPreview((v) => !v)}
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              {showOpenAiPreview ? "Hide JSONL Preview" : "Show JSONL Preview"}
            </button>
            {showOpenAiPreview && (
              <pre className="font-mono-code max-h-48 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-emerald-100">
                {openai.content || "(no exportable approved records)"}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
