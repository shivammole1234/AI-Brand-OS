import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { DiscoveryPromptCategory } from "@/lib/types";

const ALLOWED_CATEGORIES: DiscoveryPromptCategory[] = [
  "brand",
  "product",
  "category",
  "competitor_comparison",
  "custom",
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = String(body.text || "").trim();
    if (text.length < 5) {
      return NextResponse.json(
        { error: "Prompt text must be at least 5 characters." },
        { status: 400 }
      );
    }

    const category: DiscoveryPromptCategory = ALLOWED_CATEGORIES.includes(
      body.category as DiscoveryPromptCategory
    )
      ? (body.category as DiscoveryPromptCategory)
      : "custom";

    const store = await readStore();
    if (!store.discovery) {
      store.discovery = { prompts: [], competitors: [], observations: [] };
    }

    const now = new Date().toISOString();
    const prompt = {
      id: `dpm_${crypto.randomUUID().slice(0, 8)}`,
      text,
      category,
      targetProductId: body.targetProductId ? String(body.targetProductId) : undefined,
      active: true,
      createdAt: now,
      updatedAt: now,
      lastRunAt: null,
    };

    store.discovery.prompts.unshift(prompt);
    await writeStore(store);

    return NextResponse.json({ prompt, message: "Monitoring prompt created." });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create prompt" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = String(body.id || "");
    const store = await readStore();
    if (!store.discovery) {
      return NextResponse.json({ error: "Prompt not found" }, { status: 404 });
    }
    const idx = store.discovery.prompts.findIndex((p) => p.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: "Prompt not found" }, { status: 404 });
    }

    const current = store.discovery.prompts[idx];
    store.discovery.prompts[idx] = {
      ...current,
      text: typeof body.text === "string" && body.text.trim() ? body.text.trim() : current.text,
      category: ALLOWED_CATEGORIES.includes(body.category as DiscoveryPromptCategory)
        ? (body.category as DiscoveryPromptCategory)
        : current.category,
      active: typeof body.active === "boolean" ? body.active : current.active,
      updatedAt: new Date().toISOString(),
    };
    await writeStore(store);

    return NextResponse.json({
      prompt: store.discovery.prompts[idx],
      message: "Prompt updated.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update prompt" },
      { status: 500 }
    );
  }
}
