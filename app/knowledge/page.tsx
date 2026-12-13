"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FileWarning,
  Package,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  BrandProfile,
  KnowledgeStatus,
  KnowledgeSummary,
  ProductCompletenessReport,
} from "@/lib/types";
import { KpiCard, ScoreRing, StatusBadge } from "@/components/UiPrimitives";
import { BrandPoliciesPanel } from "@/components/BrandPoliciesPanel";
import { formatInr, formatRelativeTime } from "@/lib/format";

interface KnowledgeProductRow {
  id: string;
  title: string;
  vendor: string;
  category: string;
  sku: string;
  price: number;
  inStock: boolean;
  imageUrl: string;
  variantsCount: number;
  faqsCount: number;
  faqVerification: KnowledgeStatus;
  completeness: ProductCompletenessReport;
  updatedAt: string;
}

export default function BrandKnowledgePage() {
  const [brandProfile, setBrandProfile] = useState<BrandProfile | null>(null);
  const [summary, setSummary] = useState<KnowledgeSummary | null>(null);
  const [products, setProducts] = useState<KnowledgeProductRow[]>([]);
  const [categoriesInput, setCategoriesInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [query, setQuery] = useState("");
  const [vendorFilter, setVendorFilter] = useState("all");
  const [notice, setNotice] = useState<string | null>(null);

  const loadKnowledge = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/knowledge", { cache: "no-store" });
      const json = await res.json();
      setBrandProfile(json.brandProfile || null);
      setCategoriesInput((json.brandProfile?.productCategories || []).join(", "));
      setSummary(json.summary || null);
      setProducts(json.products || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadKnowledge();
  }, []);

  const handleSaveBrandProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandProfile) return;
    setSaving(true);
    try {
      const res = await fetch("/api/knowledge", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...brandProfile,
          productCategories: categoriesInput
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean),
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setBrandProfile(json.brandProfile);
        setSummary(json.summary);
        setNotice("Brand profile saved successfully.");
        setTimeout(() => setNotice(null), 4000);
      }
    } finally {
      setSaving(false);
    }
  };

  const vendors = Array.from(
    new Set(products.map((p) => p.vendor).filter(Boolean))
  ).sort();

  const filtered = products.filter((p) => {
    const q = query.trim().toLowerCase();
    const matchesQ =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q);
    const matchesV = vendorFilter === "all" || p.vendor === vendorFilter;
    return matchesQ && matchesV;
  });

  if (loading && !summary) {
    return (
      <div className="flex h-64 items-center justify-center">
        <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Brand Knowledge Engine
            </h1>
            <StatusBadge variant="indigo">
              {brandProfile?.officialName || "Single Brand"}
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Canonical product facts, provenance tracking, verification status, and completeness scoring.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setShowProfileEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <BookOpen className="h-3.5 w-3.5" />
            {showProfileEditor ? "Hide Brand Profile" : "Edit Brand Profile"}
          </button>
          <button
            onClick={loadKnowledge}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* KPI Row */}
      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Total Products"
            value={String(summary.totalProducts)}
            subtext={`Last sync: ${formatRelativeTime(summary.lastSyncAt)}`}
            icon={<Package className="h-4 w-4" />}
            accent="indigo"
          />
          <KpiCard
            label="Complete / Incomplete"
            value={`${summary.completeProducts} / ${summary.incompleteProducts}`}
            subtext={`Avg completeness: ${summary.averageCompleteness}% (target ≥ 80%)`}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accent={summary.completeProducts > 0 ? "emerald" : "amber"}
          />
          <KpiCard
            label="Verified Facts"
            value={String(summary.verifiedFacts)}
            subtext="Shopify-synced & merchant-verified facts"
            icon={<ShieldCheck className="h-4 w-4" />}
            accent="emerald"
          />
          <KpiCard
            label="Pending Claims & Missing"
            value={String(summary.pendingClaims)}
            subtext={`${summary.missingInfoCount} missing fields across catalog`}
            icon={<FileWarning className="h-4 w-4" />}
            accent={summary.pendingClaims > 0 ? "amber" : "emerald"}
          />
        </div>
      )}

      {/* Editable Brand Profile */}
      {showProfileEditor && brandProfile && (
        <form
          onSubmit={handleSaveBrandProfile}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Canonical Brand Profile
              </h2>
              <p className="text-xs text-slate-500">
                Used across product completeness checks, policy links, and structured data.
              </p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Brand Profile"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Official Brand Name</span>
              <input
                type="text"
                value={brandProfile.officialName}
                onChange={(e) =>
                  setBrandProfile({ ...brandProfile, officialName: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Industry</span>
              <input
                type="text"
                value={brandProfile.industry}
                onChange={(e) =>
                  setBrandProfile({ ...brandProfile, industry: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Website URL</span>
              <input
                type="url"
                value={brandProfile.websiteUrl}
                onChange={(e) =>
                  setBrandProfile({ ...brandProfile, websiteUrl: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Brand Description</span>
              <input
                type="text"
                value={brandProfile.description}
                onChange={(e) =>
                  setBrandProfile({ ...brandProfile, description: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Logo URL</span>
              <input
                type="url"
                value={brandProfile.logoUrl}
                onChange={(e) =>
                  setBrandProfile({ ...brandProfile, logoUrl: e.target.value })
                }
                placeholder="https://..."
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Contact Email</span>
              <input
                type="email"
                value={brandProfile.contactEmail}
                onChange={(e) =>
                  setBrandProfile({ ...brandProfile, contactEmail: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Contact Phone</span>
              <input
                type="text"
                value={brandProfile.contactPhone}
                onChange={(e) =>
                  setBrandProfile({ ...brandProfile, contactPhone: e.target.value })
                }
                placeholder="+91 ..."
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Support URL</span>
              <input
                type="url"
                value={brandProfile.supportUrl}
                onChange={(e) =>
                  setBrandProfile({ ...brandProfile, supportUrl: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Shipping Policy URL</span>
              <input
                type="url"
                value={brandProfile.shippingPolicyUrl}
                onChange={(e) =>
                  setBrandProfile({ ...brandProfile, shippingPolicyUrl: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Return Policy URL</span>
              <input
                type="url"
                value={brandProfile.returnPolicyUrl}
                onChange={(e) =>
                  setBrandProfile({ ...brandProfile, returnPolicyUrl: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Product Categories (comma-separated)</span>
              <input
                type="text"
                value={categoriesInput}
                onChange={(e) => setCategoriesInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Instagram URL</span>
              <input
                type="url"
                value={brandProfile.socialLinks.instagram || ""}
                onChange={(e) =>
                  setBrandProfile({
                    ...brandProfile,
                    socialLinks: { ...brandProfile.socialLinks, instagram: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">YouTube URL</span>
              <input
                type="url"
                value={brandProfile.socialLinks.youtube || ""}
                onChange={(e) =>
                  setBrandProfile({
                    ...brandProfile,
                    socialLinks: { ...brandProfile.socialLinks, youtube: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">LinkedIn URL</span>
              <input
                type="url"
                value={brandProfile.socialLinks.linkedin || ""}
                onChange={(e) =>
                  setBrandProfile({
                    ...brandProfile,
                    socialLinks: { ...brandProfile.socialLinks, linkedin: e.target.value },
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </label>
          </div>
        </form>
      )}

      {/* Approval-Gated Brand Policies */}
      <BrandPoliciesPanel />

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, SKU, or category..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={vendorFilter}
          onChange={(e) => setVendorFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
        >
          <option value="all">All Vendors ({products.length})</option>
          {vendors.map((v) => (
            <option key={v} value={v}>
              {v} ({products.filter((p) => p.vendor === v).length})
            </option>
          ))}
        </select>
      </div>

      {/* Product Knowledge Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Completeness</th>
                <th className="px-5 py-3">Product & Brand</th>
                <th className="px-5 py-3">Facts Status</th>
                <th className="px-5 py-3">Missing Information</th>
                <th className="px-5 py-3">Updated</th>
                <th className="px-5 py-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <ScoreRing score={p.completeness.score} size={42} strokeWidth={4} />
                  </td>
                  <td className="px-5 py-3">
                    <p className="font-semibold text-slate-900">{p.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {p.vendor || "—"} • {formatInr(p.price)} • {p.sku}
                    </p>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge variant="success">
                        {p.completeness.verifiedFactsCount} verified
                      </StatusBadge>
                      {p.completeness.pendingFactsCount > 0 && (
                        <StatusBadge variant="warning">
                          <Clock className="h-3 w-3" /> {p.completeness.pendingFactsCount} pending
                        </StatusBadge>
                      )}
                    </div>
                  </td>
                  <td className="max-w-xs px-5 py-3">
                    {p.completeness.missingFields.length === 0 ? (
                      <StatusBadge variant="success">Complete</StatusBadge>
                    ) : (
                      <div className="flex items-start gap-1 text-[11px] text-slate-600">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                        <span className="line-clamp-2">
                          {p.completeness.missingFields.slice(0, 3).join(", ")}
                          {p.completeness.missingFields.length > 3
                            ? ` +${p.completeness.missingFields.length - 3} more`
                            : ""}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-500">
                    {formatRelativeTime(p.updatedAt)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Link
                      href={`/knowledge/${p.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50"
                    >
                      Inspect <ArrowRight className="h-3 w-3" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
