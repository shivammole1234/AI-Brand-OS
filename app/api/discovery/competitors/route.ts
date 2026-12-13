import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { isValidHttpUrl } from "@/lib/schema/approval";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Competitor name is required." }, { status: 400 });
    }

    const rawUrl = typeof body.websiteUrl === "string" ? body.websiteUrl.trim() : "";
    if (rawUrl && !isValidHttpUrl(rawUrl)) {
      return NextResponse.json(
        { error: "Competitor website must be a valid HTTP/HTTPS URL." },
        { status: 400 }
      );
    }

    const store = await readStore();
    if (!store.discovery) {
      store.discovery = { prompts: [], competitors: [], observations: [] };
    }

    const competitor = {
      id: `cmp_${crypto.randomUUID().slice(0, 8)}`,
      name,
      websiteUrl: rawUrl || undefined,
      categories: Array.isArray(body.categories)
        ? body.categories.map((c: unknown) => String(c).trim()).filter(Boolean)
        : [],
      trackingStatus: "active" as const,
      createdAt: new Date().toISOString(),
    };

    store.discovery.competitors.push(competitor);
    await writeStore(store);

    return NextResponse.json({ competitor, message: "Competitor added." });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add competitor" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = String(body.id || "");
    const store = await readStore();
    const list = store.discovery?.competitors || [];
    const idx = list.findIndex((c) => c.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: "Competitor not found" }, { status: 404 });
    }
    list[idx] = {
      ...list[idx],
      trackingStatus: body.trackingStatus === "paused" ? "paused" : "active",
    };
    await writeStore(store);
    return NextResponse.json({ competitor: list[idx] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update competitor" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id") || "";
    const store = await readStore();
    if (!store.discovery) {
      return NextResponse.json({ error: "Competitor not found" }, { status: 404 });
    }
    store.discovery.competitors = store.discovery.competitors.filter((c) => c.id !== id);
    await writeStore(store);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete competitor" },
      { status: 500 }
    );
  }
}
