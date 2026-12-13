"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, Save, ShieldCheck } from "lucide-react";
import { BrandPolicies } from "@/lib/types";
import { StatusBadge } from "./UiPrimitives";

const POLICY_META: Array<{
  key: keyof BrandPolicies;
  label: string;
  placeholder: string;
}> = [
  { key: "shipping", label: "Shipping Policy", placeholder: "e.g. Free shipping across India on orders above ₹699." },
  { key: "deliveryEstimates", label: "Delivery Estimates", placeholder: "e.g. 2-4 business days for metros, 4-7 days pan-India." },
  { key: "cod", label: "Cash on Delivery (COD)", placeholder: "e.g. COD available on orders up to ₹5,000." },
  { key: "returns", label: "Returns Policy", placeholder: "e.g. 14-day return window for unopened or damaged products." },
  { key: "refunds", label: "Refunds Policy", placeholder: "e.g. Refunds processed to original payment method within 5-7 business days." },
  { key: "exchanges", label: "Exchanges Policy", placeholder: "e.g. Free replacement within 7 days for transit-damaged items." },
  { key: "cancellation", label: "Cancellation Policy", placeholder: "e.g. Orders can be cancelled before dispatch via email/WhatsApp." },
  { key: "contact", label: "Contact Information", placeholder: "e.g. Email: care@brand.com | Support hours: Mon-Sat 10AM-6PM IST" },
];

export function BrandPoliciesPanel() {
  const [policies, setPolicies] = useState<BrandPolicies | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/knowledge/policies", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.policies) setPolicies(json.policies);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    if (!policies) return;
    setSaving(true);
    try {
      const res = await fetch("/api/knowledge/policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(policies),
      });
      const json = await res.json();
      if (res.ok) {
        setPolicies(json.policies);
        setNotice(json.message);
        setTimeout(() => setNotice(null), 4500);
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading || !policies) {
    return (
      <div className="flex h-24 items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
      </div>
    );
  }

  const approvedCount = POLICY_META.filter(
    (m) => policies[m.key]?.approved && policies[m.key]?.value.trim()
  ).length;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              Brand Policies (Approval-Gated)
            </h2>
            <StatusBadge variant={approvedCount > 0 ? "success" : "warning"}>
              {approvedCount}/{POLICY_META.length} approved
            </StatusBadge>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Only policies explicitly marked <strong>Approved</strong> appear in public `/llms.txt` and `JSON-LD`.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Saving..." : "Save & Publish Approved"}
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {POLICY_META.map(({ key, label, placeholder }) => {
          const entry = policies[key];
          return (
            <div
              key={key}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-900">{label}</label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium">
                  <input
                    type="checkbox"
                    checked={entry.approved}
                    onChange={(e) =>
                      setPolicies({
                        ...policies,
                        [key]: { ...entry, approved: e.target.checked },
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
                  />
                  <span className={entry.approved ? "text-emerald-700" : "text-slate-500"}>
                    {entry.approved ? "Approved" : "Draft only"}
                  </span>
                </label>
              </div>
              <textarea
                rows={2}
                value={entry.value}
                placeholder={placeholder}
                onChange={(e) =>
                  setPolicies({
                    ...policies,
                    [key]: { ...entry, value: e.target.value },
                  })
                }
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
