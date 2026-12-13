"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PenTool,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { ContentAsset, ContentAssetStatus, ContentAssetType } from "@/lib/types";
import { StatusBadge } from "@/components/UiPrimitives";
import { formatDateTime, formatRelativeTime } from "@/lib/format";

const CONTENT_TYPES: Array<{ value: ContentAssetType; label: string; group: string }> = [
  { value: "product_description", label: "Product Description", group: "Product" },
  { value: "product_summary", label: "Short Product Summary", group: "Product" },
  { value: "product_detailed", label: "Detailed Product Info", group: "Product" },
  { value: "product_faq", label: "Product FAQs", group: "Product" },
  { value: "ingredient_explanation", label: "Ingredient Explanation", group: "Product" },
  { value: "usage_instructions", label: "Usage Instructions", group: "Product" },
  { value: "product_comparison", label: "Product Comparison", group: "Product" },
  { value: "brand_overview", label: "Brand Overview", group: "Brand" },
  { value: "brand_about", label: "About the Brand", group: "Brand" },
  { value: "brand_philosophy", label: "Brand Philosophy", group: "Brand" },
  { value: "brand_faq", label: "Brand FAQs", group: "Brand" },
  { value: "category_intro", label: "Category Introduction", group: "Brand" },
  { value: "educational_article", label: "Educational Article", group: "Discovery" },
  { value: "selection_guide", label: "Product Selection Guide", group: "Discovery" },
  { value: "buying_guide", label: "Buying Guide", group: "Discovery" },
  { value: "category_faq", label: "Category FAQs", group: "Discovery" },
];

function badgeVariant(
  status: ContentAssetStatus
): "success" | "warning" | "danger" | "neutral" | "indigo" {
  if (status === "published") return "success";
  if (status === "approved") return "indigo";
  if (status === "in_review" || status === "draft") return "warning";
  if (status === "rejected") return "danger";
  return "neutral";
}

export default function ContentStudioPage() {
  const [assets, setAssets] = useState<ContentAsset[]>([]);
  const [products, setProducts] = useState<Array<{ id: string; title: string; vendor: string }>>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; type: "ok" | "err" } | null>(null);

  // Generation form
  const [genType, setGenType] = useState<ContentAssetType>("product_description");
  const [genProductId, setGenProductId] = useState("");
  const [genInstructions, setGenInstructions] = useState("");

  // Editor state
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");

  const flash = (text: string, type: "ok" | "err" = "ok") => {
    setNotice({ text, type });
    setTimeout(() => setNotice(null), 5000);
  };

  const loadAssets = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/content", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        const list: ContentAsset[] = json.assets || [];
        setAssets(list);
        setProducts(json.products || []);
        if (!selectedId && list.length > 0) {
          setSelectedId(list[0].id);
          setEditTitle(list[0].title);
          setEditBody(list[0].body);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = assets.find((a) => a.id === selectedId);

  const selectAsset = (asset: ContentAsset) => {
    setSelectedId(asset.id);
    setEditTitle(asset.title);
    setEditBody(asset.body);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: genType,
          productId: genProductId || undefined,
          customInstructions: genInstructions || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setAssets((prev) => [json.asset, ...prev]);
      selectAsset(json.asset);
      setGenInstructions("");
      flash(json.message);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Generation failed", "err");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/content/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editTitle, body: editBody }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setAssets((prev) => prev.map((a) => (a.id === json.asset.id ? json.asset : a)));
      selectAsset(json.asset);
      flash(json.message);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Save failed", "err");
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (status: ContentAssetStatus) => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/content/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setAssets((prev) => prev.map((a) => (a.id === json.asset.id ? json.asset : a)));
      selectAsset(json.asset);
      flash(`Status updated to ${status}.`);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Status update failed", "err");
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/content/${selected.id}`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setAssets((prev) => prev.map((a) => (a.id === json.asset.id ? json.asset : a)));
      selectAsset(json.asset);
      flash(json.message);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Regenerate failed", "err");
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async (action: "publish" | "unpublish") => {
    if (!selected) return;
    if (
      action === "publish" &&
      !confirm(
        `Publish this approved content to Shopify field "${selected.shopifyField}" on ${selected.productTitle}?`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/content/${selected.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (json.asset) {
        setAssets((prev) => prev.map((a) => (a.id === json.asset.id ? json.asset : a)));
        selectAsset(json.asset);
      }
      if (!res.ok) throw new Error(json.error);
      flash(json.message);
    } catch (err) {
      flash(err instanceof Error ? err.message : "Publish failed", "err");
    } finally {
      setBusy(false);
    }
  };

  const filtered = assets.filter((a) => {
    if (statusFilter && a.status !== statusFilter) return false;
    if (
      search.trim() &&
      !a.title.toLowerCase().includes(search.toLowerCase()) &&
      !(a.productTitle || "").toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
          <PenTool className="h-6 w-6 text-indigo-600" />
          Content Studio
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Generate AI-friendly product, brand, and discovery content grounded strictly in verified knowledge. All drafts require explicit review before publishing.
        </p>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {notice.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          {notice.text}
        </div>
      )}

      {/* Generator Bar */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Sparkles className="h-4 w-4 text-indigo-600" />
          Generate New Grounded Content Draft
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
          <select
            value={genType}
            onChange={(e) => setGenType(e.target.value as ContentAssetType)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 lg:col-span-3"
          >
            {CONTENT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                [{t.group}] {t.label}
              </option>
            ))}
          </select>
          <select
            value={genProductId}
            onChange={(e) => setGenProductId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 lg:col-span-3"
          >
            <option value="">Brand-level (no specific product)</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title.slice(0, 42)}
              </option>
            ))}
          </select>
          <input
            value={genInstructions}
            onChange={(e) => setGenInstructions(e.target.value)}
            placeholder="Optional guidance (e.g. concise 3-line summary)"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white lg:col-span-4"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 lg:col-span-2"
          >
            <Sparkles className={`h-3.5 w-3.5 ${busy ? "animate-pulse" : ""}`} />
            {busy ? "Generating..." : "Generate Draft"}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Asset List */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assets..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-2 text-xs outline-none focus:border-indigo-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            >
              <option value="">All</option>
              <option value="draft">Draft</option>
              <option value="in_review">In Review</option>
              <option value="approved">Approved</option>
              <option value="published">Published</option>
              <option value="rejected">Rejected</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          {loading ? (
            <div className="flex h-32 items-center justify-center">
              <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              No content assets yet. Generate your first grounded draft above.
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((a) => (
                <button
                  key={a.id}
                  onClick={() => selectAsset(a)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    selectedId === a.id
                      ? "border-indigo-300 bg-indigo-50/70"
                      : "border-slate-100 hover:bg-slate-50"
                  }`}
                >
                  <p className="truncate text-xs font-semibold text-slate-900">{a.title}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <StatusBadge variant={badgeVariant(a.status)}>{a.status}</StatusBadge>
                    <span className="text-[10px] text-slate-500">
                      {a.type.replace(/_/g, " ")} • {formatRelativeTime(a.updatedAt)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Detail Editor */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-8">
          {!selected ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-400">
              Select a content asset to edit, review, approve, or publish.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge variant={badgeVariant(selected.status)}>{selected.status}</StatusBadge>
                  <StatusBadge
                    variant={
                      selected.validation.classification === "verified_facts_only"
                        ? "success"
                        : "warning"
                    }
                  >
                    {selected.validation.classification.replace(/_/g, " ")}
                  </StatusBadge>
                  {selected.shopifyField && (
                    <span className="text-[11px] text-slate-500">
                      Shopify field: <code>{selected.shopifyField}</code>
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={handleRegenerate}
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3 w-3" /> Regenerate
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                  >
                    <Save className="h-3 w-3" /> Save Edit
                  </button>
                  <button
                    onClick={() => handleStatusChange("approved")}
                    disabled={busy || !selected.validation.valid}
                    className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3 w-3" /> Approve
                  </button>
                  <button
                    onClick={() => handleStatusChange("rejected")}
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                  >
                    <XCircle className="h-3 w-3" /> Reject
                  </button>
                  {selected.status === "published" ? (
                    <button
                      onClick={() => handlePublish("unpublish")}
                      disabled={busy}
                      className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800"
                    >
                      Unpublish
                    </button>
                  ) : (
                    <button
                      onClick={() => handlePublish("publish")}
                      disabled={
                        busy ||
                        selected.status !== "approved" ||
                        selected.shopifyField !== "descriptionHtml"
                      }
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <UploadCloud className="h-3 w-3" /> Publish to Shopify
                    </button>
                  )}
                </div>
              </div>

              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500"
              />
              <textarea
                rows={8}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed text-slate-800 outline-none focus:border-indigo-500"
              />

              {/* Validation & Source Traceability */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-slate-900">Verified Source Facts (Internal)</p>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {selected.sourceFactFields.length > 0
                      ? selected.sourceFactFields.join(", ")
                      : "None"}
                  </p>
                  {selected.missingFacts.length > 0 && (
                    <p className="mt-1.5 text-[11px] text-amber-700">
                      Missing (not fabricated): {selected.missingFacts.join(", ")}
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-slate-900">
                    Validation Checks ({selected.validation.issues.length})
                  </p>
                  {selected.validation.issues.length === 0 ? (
                    <p className="mt-1 text-[11px] text-emerald-700">All safety checks passed.</p>
                  ) : (
                    <ul className="mt-1 space-y-1 text-[11px] text-amber-800">
                      {selected.validation.issues.map((iss, i) => (
                        <li key={i} className={iss.severity === "error" ? "text-rose-700" : ""}>
                          • {iss.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {selected.lastPublishError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  Last publish error (content preserved): {selected.lastPublishError}
                </p>
              )}

              {/* Version History */}
              <div className="border-t border-slate-100 pt-3">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  Version History ({selected.versions.length})
                </h3>
                <div className="mt-2 max-h-40 space-y-1.5 overflow-auto">
                  {[...selected.versions].reverse().map((v) => (
                    <div
                      key={v.version}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[11px]"
                    >
                      <span>
                        <strong>v{v.version}</strong> ({v.createdBy}) — {v.note || v.status}
                      </span>
                      <span className="text-slate-400">{formatDateTime(v.createdAt)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
