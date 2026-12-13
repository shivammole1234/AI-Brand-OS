"use client";

import React from "react";
import { DailyBotMetric } from "@/lib/types";

export function BotCrawlChart({ data }: { data: DailyBotMetric[] }) {
  if (!data || data.length === 0) return null;

  const maxVal = Math.max(...data.map((d) => d.total), 10);

  return (
    <div className="w-full">
      <div className="flex h-48 items-end gap-1.5 sm:gap-2">
        {data.map((day) => {
          const googlePct = (day["Google-Extended"] / maxVal) * 100;
          const oaiPct = (day["OAI-SearchBot"] / maxVal) * 100;
          const ppxPct = (day["PerplexityBot"] / maxVal) * 100;
          const claudePct = (day["ClaudeBot"] / maxVal) * 100;

          return (
            <div
              key={day.date}
              className="group relative flex flex-1 flex-col items-center justify-end h-full"
            >
              {/* Hover tooltip */}
              <div className="pointer-events-none absolute -top-16 z-10 hidden w-36 rounded-lg bg-slate-900 p-2 text-[10px] text-white shadow-lg group-hover:block">
                <p className="font-semibold text-slate-200">{day.date} — {day.total} hits</p>
                <p className="text-indigo-300">OAI-SearchBot: {day["OAI-SearchBot"]}</p>
                <p className="text-emerald-300">Google-Ext: {day["Google-Extended"]}</p>
                <p className="text-amber-300">Perplexity: {day["PerplexityBot"]}</p>
                <p className="text-violet-300">ClaudeBot: {day["ClaudeBot"]}</p>
              </div>
              <div className="flex w-full max-w-[28px] flex-col-reverse overflow-hidden rounded-t-md bg-slate-100">
                <div style={{ height: `${Math.max(2, googlePct * 1.6)}px` }} className="w-full bg-emerald-500/85" />
                <div style={{ height: `${Math.max(2, oaiPct * 1.6)}px` }} className="w-full bg-indigo-500/90" />
                <div style={{ height: `${Math.max(2, ppxPct * 1.6)}px` }} className="w-full bg-amber-400/90" />
                <div style={{ height: `${Math.max(2, claudePct * 1.6)}px` }} className="w-full bg-violet-500/90" />
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
        <span>{data[0]?.date}</span>
        <span>{data[Math.floor(data.length / 2)]?.date}</span>
        <span>{data[data.length - 1]?.date}</span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Google-Extended
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> OAI-SearchBot
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> PerplexityBot
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" /> ClaudeBot
        </span>
      </div>
    </div>
  );
}
