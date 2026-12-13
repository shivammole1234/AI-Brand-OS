import { NextRequest, NextResponse } from "next/server";
import { readStore } from "@/lib/db";
import { ensureBrandProfile } from "@/lib/knowledge";
import { buildGoogleMerchantFeed } from "@/lib/feeds/google-merchant";

export async function GET(req: NextRequest) {
  try {
    const store = await readStore();
    const brandProfile = ensureBrandProfile(store);
    const sp = req.nextUrl.searchParams;
    const format = sp.get("format") === "csv" ? "csv" : "tsv";
    const country = (sp.get("country") || store.settings.country || "IN").toUpperCase();
    const currency = (sp.get("currency") || store.settings.currency || "INR").toUpperCase();
    const download = sp.get("download") === "1";

    const result = buildGoogleMerchantFeed(
      store.products,
      store.settings,
      brandProfile,
      { format, country, currency }
    );

    if (download) {
      return new NextResponse(result.content, {
        status: 200,
        headers: {
          "Content-Type":
            format === "csv"
              ? "text/csv; charset=utf-8"
              : "text/tab-separated-values; charset=utf-8",
          "Content-Disposition": `attachment; filename="google-merchant-feed.${format}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate Google feed" },
      { status: 500 }
    );
  }
}
