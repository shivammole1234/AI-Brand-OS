"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  FAQItem,
  KnowledgeFact,
  KnowledgeStatus,
  ProductAISuggestions,
  ProductClaim,
  ProductCompletenessReport,
  ProductKnowledgeProfile,
  ProductVariant,
} from "@/lib/types";
import { ScoreRing, StatusBadge } from "@/components/UiPrimitives";
import { StructuredDataPreview } from "@/components/StructuredDataPreview";
import { formatDateTime, formatInr } from "@/lib/format";

interface ProductKnowledgeDetailResponse {
  product: {
    id: string;
    shopifyId: string;
    handle: string;
    title: string;
    vendor: string;
    category: string;
    sku: string;
    price: number;
    compareAtPrice?: number;
    inStock: boolean;
    inventoryQty: number;
    imageUrl: string;
    variants: ProductVariant[];
    faqs: FAQItem[];
  };
  knowledge: ProductKnowledgeProfile;
  completeness: ProductCompletenessReport;
}

function statusVariant(
  status: KnowledgeStatus
): "success" | "warning" | "danger" | "neutral" {
  if (status === "verified") return "success";
  if (status === "pending") return "warning";
  if (status === "rejected") return "danger";
  return "neutral";
}

function FactMetaRow({
  label,
  valueText,
  fact,
}: {
  label: string;
  valueText: string;
  fact: KnowledgeFact<unknown>;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-900">{label}</span>
        <StatusBadge variant={statusVariant(fact.status)}>{fact.status}</StatusBadge>
      </div>
      <p className="mt-1.5 break-words text-xs text-slate-700">
        {valueText || <span className="italic text-slate-400">Unknown / Not provided</span>}
      </p>
      <p className="mt-1.5 text-[10px] text-slate-500">
        Source: <span className="font-medium text-slate-700">{fact.source}</span> ({fact.sourceType}) • Updated{" "}
        {formatDateTime(fact.updatedAt)}
      </p>
    </div>
  );
}

export default function ProductKnowledgeDetailPage() {
  const params = useParams<{ id: string }>();
  const productId = params?.id;

  const [data, setData] = useState<ProductKnowledgeDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Editable merchant-input fields
  const [gtin, setGtin] = useState("");
  const [gtinStatus, setGtinStatus] = useState<KnowledgeStatus>("pending");
  const [ingredientsText, setIngredientsText] = useState("");
  const [ingredientsStatus, setIngredientsStatus] = useState<KnowledgeStatus>("pending");
  const [benefitsText, setBenefitsText] = useState("");
  const [benefitsStatus, setBenefitsStatus] = useState<KnowledgeStatus>("pending");
  const [intendedUsage, setIntendedUsage] = useState("");
  const [intendedUsageStatus, setIntendedUsageStatus] = useState<KnowledgeStatus>("pending");
  const [usageInstructions, setUsageInstructions] = useState("");
  const [usageInstructionsStatus, setUsageInstructionsStatus] = useState<KnowledgeStatus>("pending");
  const [certificationsText, setCertificationsText] = useState("");
  const [certificationsStatus, setCertificationsStatus] = useState<KnowledgeStatus>("pending");
  const [evidenceNote, setEvidenceNote] = useState("");
  const [evidenceStatus, setEvidenceStatus] = useState<KnowledgeStatus>("pending");
  const [faqVerification, setFaqVerification] = useState<KnowledgeStatus>("pending");
  const [claims, setClaims] = useState<ProductClaim[]>([]);
  const [newClaimStatement, setNewClaimStatement] = useState("");
  const [newClaimEvidence, setNewClaimEvidence] = useState("");
  const [approvedForDistribution, setApprovedForDistribution] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<ProductAISuggestions | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [previewRefreshKey, setPreviewRefreshKey] = useState(0);

  const hydrateForm = (k: ProductKnowledgeProfile) => {
    setGtin(k.gtin.value || "");
    setGtinStatus(k.gtin.status === "unknown" ? "pending" : k.gtin.status);
    setIngredientsText((k.ingredients.value || []).join(", "));
    setIngredientsStatus(k.ingredients.status === "unknown" ? "pending" : k.ingredients.status);
    setBenefitsText((k.benefits.value || []).join(", "));
    setBenefitsStatus(k.benefits.status === "unknown" ? "pending" : k.benefits.status);
    setIntendedUsage(k.intendedUsage.value || "");
    setIntendedUsageStatus(k.intendedUsage.status === "unknown" ? "pending" : k.intendedUsage.status);
    setUsageInstructions(k.usageInstructions.value || "");
    setUsageInstructionsStatus(
      k.usageInstructions.status === "unknown" ? "pending" : k.usageInstructions.status
    );
    setCertificationsText((k.certifications.value || []).join(", "));
    setCertificationsStatus(
      k.certifications.status === "unknown" ? "pending" : k.certifications.status
    );
    setEvidenceNote(k.evidenceNote.value || "");
    setEvidenceStatus(k.evidenceNote.status === "unknown" ? "pending" : k.evidenceNote.status);
    setFaqVerification(k.faqVerification);
    setClaims(k.claims || []);
    setApprovedForDistribution(Boolean(k.approvedForDistribution));
    setAiSuggestions(k.aiSuggestions || null);
  };

  useEffect(() => {
    if (!productId) return;
    setLoading(true);
    fetch(`/api/knowledge/products/${productId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: ProductKnowledgeDetailResponse | null) => {
        if (json) {
          setData(json);
          hydrateForm(json.knowledge);
        }
      })
      .finally(() => setLoading(false));
  }, [productId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId) return;
    setSaving(true);
    try {
      const splitList = (s: string) =>
        s
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);

      const res = await fetch(`/api/knowledge/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gtin: { value: gtin, status: gtinStatus },
          ingredients: { value: splitList(ingredientsText), status: ingredientsStatus },
          benefits: { value: splitList(benefitsText), status: benefitsStatus },
          intendedUsage: { value: intendedUsage, status: intendedUsageStatus },
          usageInstructions: {
            value: usageInstructions,
            status: usageInstructionsStatus,
          },
          certifications: {
            value: splitList(certificationsText),
            status: certificationsStatus,
          },
          evidenceNote: { value: evidenceNote, status: evidenceStatus },
          faqVerification,
          claims,
          approvedForDistribution,
        }),
      });
      const json = await res.json();
      if (res.ok && data) {
        setData({
          ...data,
          knowledge: json.knowledge,
          completeness: json.completeness,
        });
        hydrateForm(json.knowledge);
        setPreviewRefreshKey((k) => k + 1);
        setNotice("Product knowledge profile saved and completeness recalculated.");
        setTimeout(() => setNotice(null), 4000);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateSuggestions = async () => {
    if (!productId) return;
    setSuggesting(true);
    try {
      const res = await fetch(`/api/knowledge/products/${productId}/suggest`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok && json.suggestions) {
        setAiSuggestions(json.suggestions);
        setNotice(json.message);
        setTimeout(() => setNotice(null), 4000);
      } else {
        setNotice(json.error || "Could not generate AI suggestions.");
        setTimeout(() => setNotice(null), 4500);
      }
    } finally {
      setSuggesting(false);
    }
  };

  const handleAddClaim = () => {
    if (!newClaimStatement.trim()) return;
    setClaims((prev) => [
      ...prev,
      {
        id: `clm_${Date.now()}`,
        statement: newClaimStatement.trim(),
        evidence: newClaimEvidence.trim(),
        sourceType: "merchant_input",
        status: "pending",
        updatedAt: new Date().toISOString(),
      },
    ]);
    setNewClaimStatement("");
    setNewClaimEvidence("");
  };

  const handleToggleApproveDistribution = async () => {
    if (!productId || !data) return;
    const next = !approvedForDistribution;
    setSaving(true);
    try {
      const res = await fetch(`/api/knowledge/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvedForDistribution: next }),
      });
      const json = await res.json();
      if (res.ok) {
        setApprovedForDistribution(next);
        setData({ ...data, knowledge: json.knowledge, completeness: json.completeness });
        setPreviewRefreshKey((k) => k + 1);
        setNotice(
          next
            ? "Product APPROVED for public AI distribution (/llms.txt & JSON-LD updated)."
            : "Product removed from public AI distribution."
        );
        setTimeout(() => setNotice(null), 4500);
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        Product knowledge profile not found.{" "}
        <Link href="/knowledge" className="underline">
          Back to Brand Knowledge
        </Link>
      </div>
    );
  }

  const { product, knowledge, completeness } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/knowledge"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Brand Knowledge
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {product.title}
          </h1>
          <p className="text-xs text-slate-500">
            {product.vendor} • {product.category} • SKU: {product.sku} • {formatInr(product.price)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleToggleApproveDistribution}
            disabled={saving}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-xs transition ${
              approvedForDistribution
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            {approvedForDistribution ? "Approved for Distribution" : "Approve for Distribution"}
          </button>
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <ScoreRing score={completeness.score} size={50} strokeWidth={5} />
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Knowledge Completeness
              </p>
              <p className="text-[11px] text-slate-500">
                {completeness.verifiedFactsCount} verified • {completeness.pendingFactsCount} pending
              </p>
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* Missing Fields & Recommendations */}
      {completeness.recommendations.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-900">
            <AlertCircle className="h-4 w-4" />
            Missing Information & Recommendations ({completeness.missingFields.length})
          </h2>
          <ul className="mt-2.5 grid grid-cols-1 gap-1.5 text-xs text-amber-900 sm:grid-cols-2">
            {completeness.recommendations.map((rec, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Verified Shopify-Synced Facts */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-slate-900">
          Shopify-Synced & Derived Facts (Provenance Tracked)
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          <FactMetaRow label="Product Identity" valueText={knowledge.identity.value} fact={knowledge.identity} />
          <FactMetaRow label="Brand / Vendor" valueText={knowledge.brand.value} fact={knowledge.brand} />
          <FactMetaRow label="Canonical URL" valueText={knowledge.canonicalUrl.value} fact={knowledge.canonicalUrl} />
          <FactMetaRow label="SKU & Price" valueText={`${knowledge.sku.value} • ${formatInr(knowledge.price.value)} ${knowledge.currency.value}`} fact={knowledge.price} />
          <FactMetaRow label="Inventory Status" valueText={knowledge.inventoryStatus.value} fact={knowledge.inventoryStatus} />
          <FactMetaRow label="Images" valueText={`${knowledge.images.value.length} image(s) linked`} fact={knowledge.images} />
          <FactMetaRow label="Shipping Policy" valueText={knowledge.shippingInfo.value} fact={knowledge.shippingInfo} />
          <FactMetaRow label="Return Policy" valueText={knowledge.returnInfo.value} fact={knowledge.returnInfo} />
          <div className="md:col-span-2">
            <FactMetaRow label="Description" valueText={knowledge.description.value} fact={knowledge.description} />
          </div>
        </div>
      </div>

      {/* Editable Merchant Knowledge Form */}
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Enrich & Verify Product Knowledge
            </h2>
            <p className="text-xs text-slate-500">
              Merchant-entered facts keep provenance as `merchant_input`. Completeness only counts non-empty, non-rejected facts.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save Knowledge Profile"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">GTIN / EAN / Barcode</label>
              <select value={gtinStatus} onChange={(e) => setGtinStatus(e.target.value as KnowledgeStatus)} className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px]">
                <option value="verified">verified</option>
                <option value="pending">pending</option>
                <option value="rejected">rejected</option>
                <option value="unknown">unknown</option>
              </select>
            </div>
            <input value={gtin} onChange={(e) => setGtin(e.target.value)} placeholder="e.g. 8901234567890" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">Ingredients (comma-separated)</label>
              <select value={ingredientsStatus} onChange={(e) => setIngredientsStatus(e.target.value as KnowledgeStatus)} className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px]">
                <option value="verified">verified</option>
                <option value="pending">pending</option>
                <option value="rejected">rejected</option>
                <option value="unknown">unknown</option>
              </select>
            </div>
            <input value={ingredientsText} onChange={(e) => setIngredientsText(e.target.value)} placeholder="Niacinamide, Hyaluronic Acid, Ceramides" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">Benefits (comma-separated)</label>
              <select value={benefitsStatus} onChange={(e) => setBenefitsStatus(e.target.value as KnowledgeStatus)} className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px]">
                <option value="verified">verified</option>
                <option value="pending">pending</option>
                <option value="rejected">rejected</option>
                <option value="unknown">unknown</option>
              </select>
            </div>
            <input value={benefitsText} onChange={(e) => setBenefitsText(e.target.value)} placeholder="Hydration, Barrier Repair, Brightening" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">Certifications (comma-separated)</label>
              <select value={certificationsStatus} onChange={(e) => setCertificationsStatus(e.target.value as KnowledgeStatus)} className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px]">
                <option value="verified">verified</option>
                <option value="pending">pending</option>
                <option value="rejected">rejected</option>
                <option value="unknown">unknown</option>
              </select>
            </div>
            <input value={certificationsText} onChange={(e) => setCertificationsText(e.target.value)} placeholder="Dermatologically Tested, Cruelty-Free" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">Intended Usage</label>
              <select value={intendedUsageStatus} onChange={(e) => setIntendedUsageStatus(e.target.value as KnowledgeStatus)} className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px]">
                <option value="verified">verified</option>
                <option value="pending">pending</option>
                <option value="rejected">rejected</option>
                <option value="unknown">unknown</option>
              </select>
            </div>
            <input value={intendedUsage} onChange={(e) => setIntendedUsage(e.target.value)} placeholder="Daily AM/PM facial skincare for normal to dry skin" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">Supporting Evidence / Lab Note</label>
              <select value={evidenceStatus} onChange={(e) => setEvidenceStatus(e.target.value as KnowledgeStatus)} className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px]">
                <option value="verified">verified</option>
                <option value="pending">pending</option>
                <option value="rejected">rejected</option>
                <option value="unknown">unknown</option>
              </select>
            </div>
            <input value={evidenceNote} onChange={(e) => setEvidenceNote(e.target.value)} placeholder="Clinical test report URL or batch reference" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" />
          </div>

          <div className="md:col-span-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">Usage Instructions</label>
              <select value={usageInstructionsStatus} onChange={(e) => setUsageInstructionsStatus(e.target.value as KnowledgeStatus)} className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px]">
                <option value="verified">verified</option>
                <option value="pending">pending</option>
                <option value="rejected">rejected</option>
                <option value="unknown">unknown</option>
              </select>
            </div>
            <textarea rows={2} value={usageInstructions} onChange={(e) => setUsageInstructions(e.target.value)} placeholder="Apply 2-3 drops on clean damp skin before moisturizer." className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500" />
          </div>
        </div>

        {/* AI-generated FAQ Verification */}
        <div className="border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">
                Product FAQs ({product.faqs.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                AI-generated FAQs remain `pending` until explicitly verified by you.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge variant={statusVariant(faqVerification)}>
                {faqVerification}
              </StatusBadge>
              <select
                value={faqVerification}
                onChange={(e) => setFaqVerification(e.target.value as KnowledgeStatus)}
                className="rounded border border-slate-200 px-2 py-1 text-xs"
              >
                <option value="verified">Mark verified</option>
                <option value="pending">Keep pending</option>
                <option value="rejected">Mark rejected</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>
          </div>
          {product.faqs.length > 0 ? (
            <div className="mt-3 space-y-2">
              {product.faqs.map((faq, i) => (
                <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-slate-900">Q: {faq.question}</p>
                  <p className="mt-0.5 text-slate-600">{faq.answer}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-400">No FAQs added yet for this product.</p>
          )}
        </div>

        {/* Product Claims & Evidence */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-xs font-semibold text-slate-900">
            Product Claims & Supporting Evidence ({claims.length})
          </h3>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              value={newClaimStatement}
              onChange={(e) => setNewClaimStatement(e.target.value)}
              placeholder="Claim statement (e.g. Fragrance-free formula)"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs sm:col-span-5"
            />
            <input
              value={newClaimEvidence}
              onChange={(e) => setNewClaimEvidence(e.target.value)}
              placeholder="Supporting evidence / doc URL"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs sm:col-span-5"
            />
            <button
              type="button"
              onClick={handleAddClaim}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" /> Add Claim
            </button>
          </div>
          {claims.length > 0 && (
            <div className="mt-3 space-y-2">
              {claims.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">{c.statement}</p>
                    <p className="text-[11px] text-slate-500">
                      Evidence: {c.evidence || "None attached"} • Source: {c.sourceType}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={c.status}
                      onChange={(e) =>
                        setClaims((prev) =>
                          prev.map((x) =>
                            x.id === c.id
                              ? { ...x, status: e.target.value as KnowledgeStatus }
                              : x
                          )
                        )
                      }
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="verified">verified</option>
                      <option value="pending">pending</option>
                      <option value="rejected">rejected</option>
                      <option value="unknown">unknown</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setClaims((prev) => prev.filter((x) => x.id !== c.id))}
                      className="rounded p-1 text-rose-500 hover:bg-rose-50"
                      aria-label="Remove claim"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </form>

      {/* Variants Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Product Variants ({product.variants.length})
          </h2>
        </div>
        {product.variants.length === 0 ? (
          <p className="p-5 text-xs text-slate-500">
            Default variant only — click Sync Live Shopify in Catalog to refresh variant details.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">Variant</th>
                  <th className="px-5 py-2.5">SKU</th>
                  <th className="px-5 py-2.5">Barcode / GTIN</th>
                  <th className="px-5 py-2.5">Price</th>
                  <th className="px-5 py-2.5">Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {product.variants.map((v) => (
                  <tr key={v.id}>
                    <td className="px-5 py-2.5 font-medium text-slate-900">{v.title}</td>
                    <td className="px-5 py-2.5 text-slate-600">{v.sku || "—"}</td>
                    <td className="px-5 py-2.5 text-slate-600">{v.barcode || "—"}</td>
                    <td className="px-5 py-2.5 font-semibold text-slate-900">{formatInr(v.price)}</td>
                    <td className="px-5 py-2.5">
                      <StatusBadge variant={v.inStock ? "success" : "danger"}>
                        {v.inStock ? `In Stock (${v.inventoryQty})` : "Out of Stock"}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* AI Assistance Drafts */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                AI Review Suggestions (Drafts Only)
              </h2>
              <StatusBadge variant="warning">Never Auto-Verified</StatusBadge>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Uses your active AI router (Groq → OpenRouter → Gemini) to draft missing facts, descriptions, usage notes, and buyer questions.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateSuggestions}
            disabled={suggesting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Sparkles className={`h-3.5 w-3.5 ${suggesting ? "animate-pulse" : ""}`} />
            {suggesting ? "Drafting..." : "Draft AI Suggestions"}
          </button>
        </div>

        {aiSuggestions && (
          <div className="mt-4 space-y-3 rounded-xl border border-indigo-100 bg-white p-4 text-xs">
            <p className="text-[10px] font-medium text-indigo-600">
              AI-Generated Draft via {aiSuggestions.provider} ({aiSuggestions.model}) • {formatDateTime(aiSuggestions.generatedAt)}
            </p>
            {aiSuggestions.suggestedDescription && (
              <div>
                <p className="font-semibold text-slate-900">Suggested Description Draft</p>
                <p className="mt-0.5 text-slate-600">{aiSuggestions.suggestedDescription}</p>
              </div>
            )}
            {aiSuggestions.suggestedUsage && (
              <div>
                <p className="font-semibold text-slate-900">Draft Usage Explanation</p>
                <p className="mt-0.5 text-slate-600">{aiSuggestions.suggestedUsage}</p>
                <button
                  type="button"
                  onClick={() => {
                    setUsageInstructions(aiSuggestions.suggestedUsage);
                    setUsageInstructionsStatus("pending");
                  }}
                  className="mt-1 text-[11px] font-medium text-indigo-600 hover:underline"
                >
                  Copy to Usage Instructions (keeps status pending)
                </button>
              </div>
            )}
            {aiSuggestions.missingInfo.length > 0 && (
              <div>
                <p className="font-semibold text-slate-900">AI-Spotted Missing Info</p>
                <ul className="mt-0.5 list-disc pl-4 text-slate-600">
                  {aiSuggestions.missingInfo.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
            {aiSuggestions.customerQuestions.length > 0 && (
              <div>
                <p className="font-semibold text-slate-900">Potential Customer Questions</p>
                <ul className="mt-0.5 list-disc pl-4 text-slate-600">
                  {aiSuggestions.customerQuestions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Structured Data Preview & Validation */}
      <StructuredDataPreview productId={product.id} refreshKey={previewRefreshKey} />
    </div>
  );
}
