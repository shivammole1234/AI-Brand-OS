import { NextResponse } from "next/server";
import { readStore } from "@/lib/db";
import { computeFinancialMetricsByCurrency } from "@/lib/telemetry/attribution";

export async function GET() {
  try {
    const store = await readStore();
    const state = store.telemetryV2 || {
      crawlerEvents: [],
      referralSessions: [],
      orderAttributions: [],
      processedWebhooks: [],
      attributionModel: "last_touch" as const,
      attributionWindowDays: 7,
      retentionDays: 90,
    };

    const financials = computeFinancialMetricsByCurrency(
      state.orderAttributions,
      state.referralSessions
    );

    return NextResponse.json({
      attributionModel: state.attributionModel,
      attributionWindowDays: state.attributionWindowDays,
      retentionDays: state.retentionDays,
      financials,
      records: state.orderAttributions.slice(0, 100),
      privacyNote:
        "No customer addresses, emails, phone numbers, or payment details are stored. Crawler activity is never counted as human sessions or revenue.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load attribution metrics" },
      { status: 500 }
    );
  }
}
