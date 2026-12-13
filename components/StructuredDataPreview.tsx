"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { StatusBadge } from "./UiPrimitives";
import { formatDateTime } from "@/lib/format";

interface ValidationIssue {
  code: string;
  severity: "error" | "warning";
  category: "schema_structural" | "rich_results" | "data_quality";
  message: string;
  path?: string;
}

interface SchemaPreviewResponse {
  productId: string;
  title: string;
  jsonLd: string;
  schemaTypes: string[];
  validation: {
    valid: boolean;
    structuralErrors: ValidationIssue[];
    richResultWarnings: ValidationIssue[];
    dataQualityWarnings: ValidationIssue[];
    checkedAt: string;
  };
  generatedAt: string;
  lastSyncAt: string | null;
  approvedForDistribution: boolean;
}

export function StructuredDataPreview({
  productId,
  refreshKey,
}: {
  productId: string;
  refreshKey?: number;
}) {
  const [data, setData] = useState<SchemaPreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/knowledge/products/${productId}/schema`, {
        cache: "no-store",
      });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview, refreshKey]);

  const handleCopy = async () => {
    if (!data?.jsonLd) return;
    await navigator.clipboard.writeText(data.jsonLd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!data?.jsonLd) return;
    const blob = new Blob([data.jsonLd], { type: "application/ld+json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${productId}-schema.jsonld`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Code2 className="h-4 w-4 text-indigo-600" />
              Structured Data Preview & Validation
            </h2>
            {data && (
              <>
                <StatusBadge variant={data.validation.valid ? "success" : "danger"}>
                  {data.validation.valid ? "Schema Valid" : "Structural Errors"}
                </StatusBadge>
                <StatusBadge variant={data.approvedForDistribution ? "success" : "warning"}>
                  {data.approvedForDistribution ? "Approved" : "Not Approved"}
                </StatusBadge>
              </>
            )}
          </div>
          {data && (
            <p className="mt-0.5 text-[11px] text-slate-500">
              Generated: {formatDateTime(data.generatedAt)} • Last Sync:{" "}
              {data.lastSyncAt ? formatDateTime(data.lastSyncAt) : "Never"} • Types:{" "}
              {data.schemaTypes.join(", ") || "None"}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadPreview}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Regenerate
          </button>
          <button
            type="button"
            onClick={handleCopy}
            disabled={!data}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!data}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50/70 p-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              {data.validation.structuralErrors.length === 0 ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <XCircle className="h-3.5 w-3.5 text-rose-600" />
              )}
              Schema.org Errors ({data.validation.structuralErrors.length})
            </p>
            <ul className="mt-1.5 space-y-1 text-[11px] text-rose-700">
              {data.validation.structuralErrors.length === 0 ? (
                <li className="text-emerald-700">No structural errors.</li>
              ) : (
                data.validation.structuralErrors.map((e, i) => <li key={i}>• {e.message}</li>)
              )}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
              Rich Results Warnings ({data.validation.richResultWarnings.length})
            </p>
            <ul className="mt-1.5 space-y-1 text-[11px] text-amber-800">
              {data.validation.richResultWarnings.length === 0 ? (
                <li className="text-emerald-700">None.</li>
              ) : (
                data.validation.richResultWarnings.map((w, i) => <li key={i}>• {w.message}</li>)
              )}
            </ul>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <AlertTriangle className="h-3.5 w-3.5 text-slate-500" />
              Data Quality Warnings ({data.validation.dataQualityWarnings.length})
            </p>
            <ul className="mt-1.5 space-y-1 text-[11px] text-slate-600">
              {data.validation.dataQualityWarnings.length === 0 ? (
                <li className="text-emerald-700">None.</li>
              ) : (
                data.validation.dataQualityWarnings.map((w, i) => <li key={i}>• {w.message}</li>)
              )}
            </ul>
          </div>
        </div>
      )}

      <pre className="font-mono-code max-h-[420px] overflow-auto bg-slate-950 p-5 text-[12px] leading-relaxed text-indigo-100">
        {loading && !data ? "// Loading preview..." : data?.jsonLd || "// No preview available."}
      </pre>
      <p className="border-t border-slate-200 bg-slate-50 px-5 py-2 text-[10px] text-slate-500">
        Preview only — does not push to Shopify storefront. Internal validation checks Schema.org structure and approval gating; it does not guarantee Google rich-result eligibility.
      </p>
    </div>
  );
}
