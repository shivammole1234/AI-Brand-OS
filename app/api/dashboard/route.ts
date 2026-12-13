import { NextResponse } from "next/server";
import { computeDashboardSummary, readStore } from "@/lib/db";

export async function GET() {
  try {
    const store = await readStore();
    const summary = computeDashboardSummary(store);

    return NextResponse.json({
      summary,
      settings: store.settings,
      recentSimulations: store.simulations.slice(0, 6),
      topPriorityProducts: [...store.products]
        .sort((a, b) => a.aiReadabilityScore - b.aiReadabilityScore)
        .slice(0, 5),
      dailyBotMetrics: store.dailyBotMetrics,
      recentOrders: store.orders.slice(0, 5),
      lastUpdatedAt: store.lastUpdatedAt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard" },
      { status: 500 }
    );
  }
}
