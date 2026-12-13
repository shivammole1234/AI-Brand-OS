"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BookOpen,
  Bot,
  Code2,
  ExternalLink,
  Globe,
  LayoutDashboard,
  Menu,
  PackageSearch,
  PenTool,
  Radar,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/knowledge", label: "Brand Knowledge", icon: BookOpen },
  { href: "/content-studio", label: "Content Studio", icon: PenTool },
  { href: "/discovery", label: "Discovery", icon: Radar },
  { href: "/publishing", label: "Publishing", icon: Globe },
  { href: "/catalog", label: "Catalog & Audit", icon: PackageSearch },
  { href: "/prompts", label: "Prompt Simulator", icon: Bot },
  { href: "/studio", label: "Schema Studio", icon: Code2 },
  { href: "/telemetry", label: "Bots & Orders", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [brandName, setBrandName] = useState("Loading store...");
  const [shopifyDomain, setShopifyDomain] = useState("myshopify.com");

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.settings?.brandName) setBrandName(json.settings.brandName);
        if (json?.settings?.shopifyDomain) setShopifyDomain(json.settings.shopifyDomain);
      })
      .catch(() => {});
  }, [pathname]);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-5">
        <Link href="/" className="flex items-center gap-3" onClick={() => setMobileOpen(false)}>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-900/40">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-white">AI Brand OS</span>
              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300 ring-1 ring-indigo-500/30">
                P1
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Discovery & Commerce</p>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Store Pill */}
      <div className="px-4 pt-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
          <div className="flex items-center justify-between">
            <span className="truncate text-xs font-medium text-white">{brandName}</span>
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" title="Live Shopify store" />
          </div>
          <p className="mt-0.5 truncate text-[11px] text-slate-400">
            {shopifyDomain}
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-400">
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">INR ₹</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">India D2C</span>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="mt-5 flex-1 space-y-1 px-3">
        <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Operating System
        </p>
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-indigo-600/20 text-indigo-200 ring-1 ring-indigo-500/30"
                  : "text-slate-400 hover:bg-slate-900 hover:text-slate-100"
              }`}
            >
              <Icon className={`h-4 w-4 ${isActive ? "text-indigo-400" : "text-slate-500"}`} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Theme Toggle & Live File Link */}
      <div className="space-y-3 border-t border-slate-800/80 p-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-slate-400">Theme</span>
          <ThemeToggle compact darkSurface />
        </div>
        <a
          href="/llms.txt"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-3 py-2.5 text-xs font-medium text-slate-200 transition hover:border-indigo-500/50 hover:text-white"
        >
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Live /llms.txt
          </span>
          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
        </a>
        <p className="mt-2.5 text-center text-[10px] text-slate-500">
          Gemini 3.5 Flash Lite • Shopify GraphQL
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <span className="text-sm font-semibold text-slate-900">AI Brand OS</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700"
            >
              /llms.txt
            </a>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
