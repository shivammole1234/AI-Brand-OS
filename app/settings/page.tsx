"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, RotateCcw, Save, ShieldCheck, PlugZap } from "lucide-react";
import { BrandSettings } from "@/lib/types";
import { StatusBadge } from "@/components/UiPrimitives";
import { ThemeToggle } from "@/components/ThemeToggle";

interface EnvStatus {
  shopifyDomain: string;
  hasShopifyClientId: boolean;
  hasShopifyClientSecret: boolean;
  hasShopifyAdminToken: boolean;
  hasGeminiApiKey: boolean;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<BrandSettings | null>(null);
  const [envStatus, setEnvStatus] = useState<EnvStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4500);
  };

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      const json = await res.json();
      setSettings(json.settings);
      setEnvStatus(json.envStatus);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const json = await res.json();
      setSettings(json.settings);
      flash("Brand settings saved and /llms.txt refreshed.");
    } finally {
      setSaving(false);
    }
  };

  const handleTestShopify = async () => {
    setTesting(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_shopify" }),
      });
      const json = await res.json();
      flash(json.message);
    } finally {
      setTesting(false);
    }
  };

  const handleResetDemo = async () => {
    if (!confirm("Clear cached local data? You can re-sync live Shopify data right after.")) return;
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear_cache" }),
    });
    const json = await res.json();
    setSettings(json.settings);
    flash(json.message);
  };

  if (loading || !settings) {
    return (
      <div className="flex h-48 items-center justify-center">
        <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Settings & Integrations
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure store policies, AI crawler permissions, and inspect `.env.local` connection status.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* Appearance / Theme Preference */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Appearance</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Choose Light, Dark, or follow your operating system preference automatically.
          </p>
        </div>
        <ThemeToggle />
      </div>

      {/* Integration Status Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Shopify GraphQL Admin API</h2>
            <StatusBadge variant={envStatus?.hasShopifyAdminToken ? "success" : "warning"}>
              {envStatus?.hasShopifyAdminToken ? "Configured" : "Demo Mode"}
            </StatusBadge>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Domain: <span className="font-mono-code text-slate-700">{settings.shopifyDomain}</span>
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Add <span className="font-mono-code">SHOPIFY_ADMIN_TOKEN</span> in <span className="font-mono-code">.env.local</span> to push live metafields directly to Shopify.
          </p>
          <button
            onClick={handleTestShopify}
            disabled={testing}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <PlugZap className="h-3.5 w-3.5" />
            {testing ? "Testing..." : "Test Connection"}
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Google Gemini 3.5 Flash Lite</h2>
            <StatusBadge variant={envStatus?.hasGeminiApiKey ? "success" : "indigo"}>
              {envStatus?.hasGeminiApiKey ? "Live Grounding" : "Demo Simulator"}
            </StatusBadge>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            SDK: <span className="font-mono-code text-slate-700">@google/genai</span> + Google Search grounding
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Add <span className="font-mono-code">GEMINI_API_KEY</span> in <span className="font-mono-code">.env.local</span> to switch the Prompt Simulator and FAQ generator to live grounded Gemini calls.
          </p>
        </div>
      </div>

      {/* Brand Policy Form */}
      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-indigo-600" />
          Store Facts & Commerce Policies (Synced to JSON-LD & /llms.txt)
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Brand Name</span>
            <input
              type="text"
              value={settings.brandName}
              onChange={(e) => setSettings({ ...settings, brandName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Storefront URL</span>
            <input
              type="text"
              value={settings.storefrontUrl}
              onChange={(e) => setSettings({ ...settings, storefrontUrl: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-slate-700">Brand Positioning Tagline</span>
            <input
              type="text"
              value={settings.tagline}
              onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Return Window (Days)</span>
            <input
              type="number"
              value={settings.returnWindowDays}
              onChange={(e) =>
                setSettings({ ...settings, returnWindowDays: Number(e.target.value) || 0 })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Free Shipping Threshold (₹)</span>
            <input
              type="number"
              value={settings.freeShippingThreshold}
              onChange={(e) =>
                setSettings({ ...settings, freeShippingThreshold: Number(e.target.value) || 0 })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </label>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={settings.codAvailable}
            onChange={(e) => setSettings({ ...settings, codAvailable: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          Cash on Delivery (COD) Available Pan-India
        </label>

        {/* Crawler Toggles */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            AI Crawler Access Controls
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(settings.aiCrawlersAllowed) as Array<keyof BrandSettings["aiCrawlersAllowed"]>).map(
              (bot) => (
                <label
                  key={bot}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs font-medium text-slate-800"
                >
                  <span>{bot}</span>
                  <input
                    type="checkbox"
                    checked={settings.aiCrawlersAllowed[bot]}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        aiCrawlersAllowed: {
                          ...settings.aiCrawlersAllowed,
                          [bot]: e.target.checked,
                        },
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                </label>
              )
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Local Cache
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
