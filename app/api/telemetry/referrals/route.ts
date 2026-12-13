import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { classifyReferralSession } from "@/lib/telemetry/attribution";
import { TelemetryV2State } from "@/lib/types";

function ensureTelemetry(store: { telemetryV2?: TelemetryV2State }): TelemetryV2State {
  if (!store.telemetryV2) {
    store.telemetryV2 = {
      crawlerEvents: [],
      referralSessions: [],
      orderAttributions: [],
      processedWebhooks: [],
      attributionModel: "last_touch",
      attributionWindowDays: 7,
      retentionDays: 90,
    };
  }
  return store.telemetryV2;
}

export async function GET() {
  try {
    const store = await readStore();
    const state = ensureTelemetry(store);
    const sessions = state.referralSessions;

    return NextResponse.json({
      totalSessions: sessions.length,
      confirmedAi: sessions.filter((s) => s.classification === "confirmed_ai").length,
      probableAi: sessions.filter((s) => s.classification === "probable_ai").length,
      unknown: sessions.filter((s) => s.classification === "unknown").length,
      nonAi: sessions.filter((s) => s.classification === "non_ai").length,
      sessions: sessions.slice(0, 100),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load referral sessions" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const sessionId = String(body.sessionId || "").trim();
    const landingPage = String(body.landingPage || "").trim();
    if (!sessionId || !landingPage) {
      return NextResponse.json(
        { error: "sessionId and landingPage are required." },
        { status: 400 }
      );
    }

    const store = await readStore();
    const state = ensureTelemetry(store);
    const result = classifyReferralSession({
      sessionId,
      userAgent: typeof body.userAgent === "string" ? body.userAgent : undefined,
      referrerUrl: typeof body.referrerUrl === "string" ? body.referrerUrl : undefined,
      utmSource: typeof body.utmSource === "string" ? body.utmSource : undefined,
      utmMedium: typeof body.utmMedium === "string" ? body.utmMedium : undefined,
      utmCampaign: typeof body.utmCampaign === "string" ? body.utmCampaign : undefined,
      landingPage,
      windowDays: state.attributionWindowDays,
    });

    if (result.rejectedAsCrawler || !result.session) {
      return NextResponse.json(
        { rejected: true, reason: "Crawler user-agents are excluded from human referral sessions." },
        { status: 202 }
      );
    }

    const existingIdx = state.referralSessions.findIndex(
      (s) => s.sessionId === result.session!.sessionId
    );
    if (existingIdx >= 0) {
      // Preserve first-touch, update last-touch
      state.referralSessions[existingIdx] = {
        ...result.session,
        firstTouchAt: state.referralSessions[existingIdx].firstTouchAt,
      };
    } else {
      state.referralSessions.unshift(result.session);
      state.referralSessions = state.referralSessions.slice(0, 500);
    }

    await writeStore(store);
    return NextResponse.json({ session: result.session });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record referral" },
      { status: 500 }
    );
  }
}
