import { NextRequest, NextResponse } from "next/server";
import { readStore, writeStore } from "@/lib/db";
import { ensureBrandProfile } from "@/lib/knowledge";
import { generateLlmsTxt } from "@/lib/audit";
import { BrandPolicies } from "@/lib/types";

const POLICY_KEYS: Array<keyof BrandPolicies> = [
  "shipping",
  "deliveryEstimates",
  "cod",
  "returns",
  "refunds",
  "exchanges",
  "cancellation",
  "contact",
];

export async function GET() {
  try {
    const store = await readStore();
    const profile = ensureBrandProfile(store);
    return NextResponse.json({
      policies: profile.policies,
      updatedAt: profile.updatedAt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load policies" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const store = await readStore();
    const profile = ensureBrandProfile(store);
    const current = profile.policies!;
    const now = new Date().toISOString();

    const updated: BrandPolicies = { ...current };
    for (const key of POLICY_KEYS) {
      if (body[key] && typeof body[key] === "object") {
        const value = String(body[key].value ?? current[key].value).trim();
        const approved = Boolean(body[key].approved) && value.length > 0;
        updated[key] = {
          value,
          approved,
          updatedAt: now,
        };
      }
    }

    profile.policies = updated;
    profile.updatedAt = now;
    store.brandProfile = profile;
    // Immediately refresh approval-gated /llms.txt
    store.llmsTxtContent = generateLlmsTxt(store.settings, store.products, profile);

    await writeStore(store);

    return NextResponse.json({
      policies: updated,
      message: "Brand policies saved. Only explicitly approved policies are published to /llms.txt and JSON-LD.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save policies" },
      { status: 500 }
    );
  }
}
