import { NextRequest, NextResponse } from "next/server";
import { readStore } from "@/lib/db";
import { computeDiscoveryMetrics } from "@/lib/discovery/analyzer";
import { PROVIDER_SUPPORT_STATUS } from "@/lib/discovery/runner";

export async function GET(req: NextRequest) {
  try {
    const store = await readStore();
    const state = store.discovery || {
      prompts: [],
      competitors: [],
      observations: [],
    };

    const sp = req.nextUrl.searchParams;
    const provider = (sp.get("provider") || "").trim().toLowerCase();
    const category = (sp.get("category") || "").trim();
    const productId = (sp.get("productId") || "").trim();
    const competitor = (sp.get("competitor") || "").trim().toLowerCase();

    const filteredObs = state.observations.filter((o) => {
      if (provider && o.provider.toLowerCase() !== provider) return false;
      if (category && o.promptCategory !== category) return false;
      if (productId && o.targetProductId !== productId) return false;
      if (
        competitor &&
        !o.mentionedCompetitors.some((c) => c.toLowerCase() === competitor)
      ) {
        return false;
      }
      return true;
    });

    const metrics = computeDiscoveryMetrics(state.prompts.length, filteredObs);

    return NextResponse.json({
      metrics,
      prompts: state.prompts,
      competitors: state.competitors,
      observations: filteredObs,
      providers: PROVIDER_SUPPORT_STATUS,
      products: store.products.map((p) => ({ id: p.id, title: p.title })),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load discovery data" },
      { status: 500 }
    );
  }
}
