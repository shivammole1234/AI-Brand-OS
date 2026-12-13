"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { KpiCard, StatusBadge } from "@/components/UiPrimitives";
import { LlmsPublishingPanel } from "@/components/LlmsPublishingPanel";
import { FeedExportersPanel } from "@/components/FeedExportersPanel";
import { formatInr, formatRelativeTime } from "@/lib/format";

interface PublishingSummary {
  globalEnabled: boolean;
  totalEligibleProducts: number;
  totalProducts: number;
  enabledCount: number;
  publishedCount: number;
  requiringApprovalCount: number;
  validationErrorsCount: number;
  duplicateWarningsCount: number;
  lastPublishedAt: string | null;
}

interface PublishingItem {
  id: string;
  handle: string;
  title: string;
  vendor: string;
  price: number;
  approvedForDistribution: boolean;
  valid: boolean;
  structuralErrorsCount: number;
  richResultWarningsCount: number;
  schemaTypes: string[];
  publishing: {
    enabled: boolean;
    status: "disabled" | "pending_approval" | "published" | "error";
    lastPublishedAt: string | null;
    lastError: string | null;
    duplicateSchemaDetected: boolean;
    duplicateSchemaNotes: string[];
    faqsVisibleOnStorefront: boolean;
  };
}

export default function PublishingDashboardPage() {
  const [summary, setSummary] = useState<PublishingSummary | null>(null);
  const [items, setItems] = useState<PublishingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/publishing", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setSummary(json.summary);
        setItems(json.items || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleGlobalToggle = async () => {
    if (!summary) return;
    setBusyId("global");
    try {
      const res = await fetch("/api/publishing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_global",
          enabled: !summary.globalEnabled,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        flash(json.message);
        await loadData();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleProductAction = async (
    productId: string,
    action: "publish_product" | "disable_product" | "check_duplicates",
    faqsVisibleOnStorefront = false
  ) => {
    setBusyId(productId);
    try {
      const res = await fetch("/api/publishing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, productId, faqsVisibleOnStorefront }),
      });
      const json = await res.json();
      if (res.ok) {
        flash(
          action === "check_duplicates"
            ? json.report?.duplicateSchemaDetected
              ? "Duplicate schema detected — see notes below."
              : json.report?.notes?.[0] || "Duplicate schema check complete."
            : json.message
        );
        await loadData();
      } else {
        flash(json.error || "Action failed.");
      }
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !summary) {
    return (
      <div className="flex h-64 items-center justify-center">
        <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Storefront Schema Publishing
            </h1>
            <StatusBadge variant={summary?.globalEnabled ? "success" : "warning"}>
              {summary?.globalEnabled ? "Global Publishing ON" : "Global Publishing OFF"}
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Publish validated JSON-LD to Shopify via Theme App Extension metafields (`ai_brand_os.schema_enabled`).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleGlobalToggle}
            disabled={busyId === "global"}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold shadow-xs ${
              summary?.globalEnabled
                ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                : "bg-emerald-600 text-white hover:bg-emerald-700"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            {summary?.globalEnabled ? "Disable Global Publishing" : "Enable Global Publishing"}
          </button>
          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-medium text-indigo-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Eligible / Total"
            value={`${summary.totalEligibleProducts} / ${summary.totalProducts}`}
            subtext={`${summary.requiringApprovalCount} awaiting knowledge approval`}
            icon={<ShieldCheck className="h-4 w-4" />}
            accent="indigo"
          />
          <KpiCard
            label="Enabled / Published"
            value={`${summary.enabledCount} / ${summary.publishedCount}`}
            subtext={`Last publish: ${formatRelativeTime(summary.lastPublishedAt)}`}
            icon={<Globe className="h-4 w-4" />}
            accent="emerald"
          />
          <KpiCard
            label="Validation Errors"
            value={String(summary.validationErrorsCount)}
            subtext="Products failing structural validation"
            icon={<XCircle className="h-4 w-4" />}
            accent={summary.validationErrorsCount > 0 ? "rose" : "emerald"}
          />
          <KpiCard
            label="Duplicate Warnings"
            value={String(summary.duplicateWarningsCount)}
            subtext="Existing theme/app Product schema detected"
            icon={<AlertTriangle className="h-4 w-4" />}
            accent={summary.duplicateWarningsCount > 0 ? "amber" : "emerald"}
          />
        </div>
      )}

      <LlmsPublishingPanel />

      <FeedExportersPanel />

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Product</th>
                <th className="px-5 py-3">Approval & Validation</th>
                <th className="px-5 py-3">Publishing Status</th>
                <th className="px-5 py-3">Duplicate Check</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const isBusy = busyId === item.id;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <Link
                        href={`/knowledge/${item.id}`}
                        className="font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        {item.title}
                      </Link>
                      <p className="text-[11px] text-slate-500">
                        {item.vendor || "—"} • {formatInr(item.price)}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          variant={item.approvedForDistribution ? "success" : "warning"}
                        >
                          {item.approvedForDistribution ? "Approved" : "Needs approval"}
                        </StatusBadge>
                        <StatusBadge variant={item.valid ? "indigo" : "danger"}>
                          {item.valid ? "Valid" : `${item.structuralErrorsCount} err`}
                        </StatusBadge>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge
                        variant={
                          item.publishing.status === "published"
                            ? "success"
                            : item.publishing.status === "error"
                            ? "danger"
                            : "neutral"
                        }
                      >
                        {item.publishing.status}
                      </StatusBadge>
                      {item.publishing.lastPublishedAt && (
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {formatRelativeTime(item.publishing.lastPublishedAt)}
                        </p>
                      )}
                      {item.publishing.lastError && (
                        <p className="mt-0.5 text-[10px] text-rose-600">
                          {item.publishing.lastError}
                        </p>
                      )}
                    </td>
                    <td className="max-w-xs px-5 py-3">
                      {item.publishing.duplicateSchemaDetected ? (
                        <span className="text-[11px] font-medium text-amber-700">
                          Duplicate detected
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">No conflict flagged</span>
                      )}
                      {item.publishing.duplicateSchemaNotes[0] && (
                        <p className="truncate text-[10px] text-slate-500">
                          {item.publishing.duplicateSchemaNotes[0]}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleProductAction(item.id, "check_duplicates")}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <ScanSearch className="h-3 w-3" /> Check
                        </button>
                        {item.publishing.enabled ? (
                          <button
                            onClick={() => handleProductAction(item.id, "disable_product")}
                            disabled={isBusy}
                            className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                          >
                            Disable
                          </button>
                        ) : (
                          <button
                            onClick={() => handleProductAction(item.id, "publish_product")}
                            disabled={isBusy || !item.valid || !summary?.globalEnabled}
                            className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                          >
                            Publish
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
