import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { ensureBrandProfile } from "@/lib/knowledge";
import { runDiscoveryPrompt } from "@/lib/discovery/runner";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const promptId = String(body.promptId || "");
    const runKey = typeof body.runKey === "string" ? body.runKey.trim() : undefined;
    const useSearchGrounding = Boolean(body.useSearchGrounding);

    const store = await readStore();
    if (!store.discovery) {
      store.discovery = { prompts: [], competitors: [], observations: [] };
    }
    const prompt = store.discovery.prompts.find((p) => p.id === promptId);
    if (!prompt) {
      return NextResponse.json({ error: "Prompt not found" }, { status: 404 });
    }

    const brandProfile = ensureBrandProfile(store);
    const { observation, duplicate } = await runDiscoveryPrompt({
      prompt,
      brandProfile,
      settings: store.settings,
      products: store.products,
      competitors: store.discovery.competitors,
      existingObservations: store.discovery.observations,
      runKey,
      useSearchGrounding,
    });

    if (!duplicate) {
      store.discovery.observations.unshift(observation);
      store.discovery.observations = store.discovery.observations.slice(0, 200);
      const pIdx = store.discovery.prompts.findIndex((p) => p.id === promptId);
      if (pIdx !== -1) {
        store.discovery.prompts[pIdx].lastRunAt = observation.executedAt;
      }
      await writeStore(store);
    }

    return NextResponse.json({
      observation,
      duplicate,
      message: duplicate
        ? "Duplicate run skipped — returning existing observation."
        : observation.status === "succeeded"
        ? `Run completed via ${observation.provider} (${observation.model}).`
        : "Run failed (excluded from visibility metrics).",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Discovery run failed" },
      { status: 500 }
    );
  }
}
