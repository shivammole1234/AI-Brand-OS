import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { runPromptSimulationWithGemini } from "@/lib/gemini";
import { PromptScenario } from "@/lib/types";

import { AllProvidersFailedError, DEFAULT_USER_ERROR_MESSAGE } from "@/lib/ai";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const store = await readStore();

    let prompt: PromptScenario | undefined;
    if (body.promptId) {
      prompt = store.prompts.find((p) => p.id === body.promptId);
    }

    if (!prompt && body.query) {
      prompt = {
        id: `prm_adhoc_${Date.now()}`,
        query: String(body.query).trim(),
        language: body.language === "Hinglish" ? "Hinglish" : "English",
        intent: ["discovery", "comparison", "policy", "purchase"].includes(body.intent)
          ? body.intent
          : "discovery",
        targetProductId: body.targetProductId || undefined,
        lastRunAt: null,
      };
      store.prompts.unshift(prompt);
    }

    if (!prompt) {
      return NextResponse.json(
        { error: "Provide either promptId or query" },
        { status: 400 }
      );
    }

    const useSearchGrounding = body.useSearchGrounding !== false;

    const simulation = await runPromptSimulationWithGemini(
      prompt,
      store.settings,
      store.products,
      { useSearchGrounding }
    );

    const pIdx = store.prompts.findIndex((p) => p.id === prompt!.id);
    if (pIdx !== -1) {
      store.prompts[pIdx].lastRunAt = simulation.timestamp;
    }

    store.simulations.unshift(simulation);
    store.simulations = store.simulations.slice(0, 50);

    await writeStore(store);

    return NextResponse.json({ simulation });
  } catch (err) {
    if (err instanceof AllProvidersFailedError) {
      return NextResponse.json(
        { error: DEFAULT_USER_ERROR_MESSAGE },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : DEFAULT_USER_ERROR_MESSAGE },
      { status: 500 }
    );
  }
}
