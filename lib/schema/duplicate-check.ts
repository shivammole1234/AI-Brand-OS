export interface DuplicateSchemaReport {
  checkedUrl: string;
  reachable: boolean;
  existingProductCount: number;
  existingProductGroupCount: number;
  existingOrganizationCount: number;
  hasAiBrandOsScript: boolean;
  duplicateSchemaDetected: boolean;
  notes: string[];
  checkedAt: string;
}

/**
 * Parses raw HTML for <script type="application/ld+json"> blocks and detects
 * existing Product, ProductGroup, or Organization entities that may conflict
 * with AI Brand OS output.
 */
export function analyzeHtmlForDuplicateSchemas(
  html: string,
  checkedUrl: string,
  expectedPrice?: number
): DuplicateSchemaReport {
  const checkedAt = new Date().toISOString();
  const scriptRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

  let existingProductCount = 0;
  let existingProductGroupCount = 0;
  let existingOrganizationCount = 0;
  let hasAiBrandOsScript = false;
  const notes: string[] = [];

  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    const fullTag = match[0];
    const body = match[1].trim();
    const isOurs = /data-source=["']ai-brand-os/i.test(fullTag);
    if (isOurs) {
      hasAiBrandOsScript = true;
      continue;
    }

    try {
      const parsed = JSON.parse(body);
      const nodes: Array<Record<string, unknown>> = Array.isArray(parsed?.["@graph"])
        ? parsed["@graph"]
        : Array.isArray(parsed)
        ? parsed
        : [parsed];

      for (const node of nodes) {
        if (!node || typeof node !== "object") continue;
        const type = node["@type"];
        if (type === "Product") {
          existingProductCount++;
          const offer = node.offers as Record<string, unknown> | undefined;
          const themePrice =
            offer && typeof offer.price !== "undefined"
              ? Number(offer.price)
              : undefined;
          if (
            expectedPrice &&
            themePrice &&
            Number.isFinite(themePrice) &&
            Math.abs(themePrice - expectedPrice) > 1
          ) {
            notes.push(
              `Price mismatch: existing theme schema reports ${themePrice}, Shopify catalog price is ${expectedPrice}.`
            );
          }
        } else if (type === "ProductGroup") {
          existingProductGroupCount++;
        } else if (type === "Organization") {
          existingOrganizationCount++;
        }
      }
    } catch {
      // Ignore malformed third-party JSON-LD blocks
    }
  }

  if (existingProductCount > 0 || existingProductGroupCount > 0) {
    notes.push(
      `Existing theme/app already outputs ${existingProductCount} Product and ${existingProductGroupCount} ProductGroup schema block(s). Disable theme Product JSON-LD before enabling AI Brand OS output to avoid duplicates.`
    );
  }
  if (existingOrganizationCount > 0) {
    notes.push(
      `Existing theme/app already outputs ${existingOrganizationCount} Organization schema block(s).`
    );
  }

  return {
    checkedUrl,
    reachable: true,
    existingProductCount,
    existingProductGroupCount,
    existingOrganizationCount,
    hasAiBrandOsScript,
    duplicateSchemaDetected:
      existingProductCount > 0 || existingProductGroupCount > 0,
    notes,
    checkedAt,
  };
}

export async function checkStorefrontDuplicateSchema(
  productUrl: string,
  expectedPrice?: number
): Promise<DuplicateSchemaReport> {
  const checkedAt = new Date().toISOString();
  try {
    const res = await fetch(productUrl, {
      method: "GET",
      headers: { "User-Agent": "AI-Brand-OS-Schema-Check/1.0" },
      cache: "no-store",
    });
    if (!res.ok) {
      return {
        checkedUrl: productUrl,
        reachable: false,
        existingProductCount: 0,
        existingProductGroupCount: 0,
        existingOrganizationCount: 0,
        hasAiBrandOsScript: false,
        duplicateSchemaDetected: false,
        notes: [
          `Storefront returned HTTP ${res.status} (password-protected dev store or unreachable). Disable storefront password or inspect rendered HTML manually.`,
        ],
        checkedAt,
      };
    }
    const html = await res.text();
    return analyzeHtmlForDuplicateSchemas(html, productUrl, expectedPrice);
  } catch (err) {
    return {
      checkedUrl: productUrl,
      reachable: false,
      existingProductCount: 0,
      existingProductGroupCount: 0,
      existingOrganizationCount: 0,
      hasAiBrandOsScript: false,
      duplicateSchemaDetected: false,
      notes: [
        err instanceof Error
          ? `Could not fetch storefront HTML: ${err.message}`
          : "Storefront unreachable.",
      ],
      checkedAt,
    };
  }
}
