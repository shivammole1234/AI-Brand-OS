import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { PromptScenario } from "@/lib/types";

export async function GET() {
  try {
    const store = await readStore();
    return NextResponse.json({
      prompts: store.prompts,
      simulations: store.simulations,
      products: store.products.map((p) => ({ id: p.id, title: p.title, price: p.price })),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load prompts" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = String(body.query || "").trim();
    if (!query) {
      return NextResponse.json({ error: "Query is required" }, { status: 400 });
    }

    const store = await readStore();
    const newPrompt: PromptScenario = {
      id: `prm_${Date.now()}`,
      query,
      language: body.language === "Hinglish" ? "Hinglish" : "English",
      intent: ["discovery", "comparison", "policy", "purchase"].includes(body.intent)
        ? body.intent
        : "discovery",
      targetProductId: body.targetProductId || undefined,
      lastRunAt: null,
    };

    store.prompts.unshift(newPrompt);
    await writeStore(store);

    return NextResponse.json({ prompt: newPrompt });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create prompt" },
      { status: 500 }
    );
  }
}
