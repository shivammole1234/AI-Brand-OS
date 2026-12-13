export interface FeedIssue {
  productId: string;
  variantId?: string;
  field: string;
  code: string;
  severity: "error" | "warning";
  message: string;
}

export interface FeedValidationSummary {
  totalProductsConsidered: number;
  exportableRecords: number;
  blockedRecords: number;
  excludedUnapprovedRecords: number;
  warningsCount: number;
  errorsCount: number;
  valid: boolean;
  issues: FeedIssue[];
}

export interface FeedBuildResult {
  platform: "google_merchant" | "openai_discovery";
  format: "tsv" | "csv" | "jsonl";
  schemaVersion: string;
  content: string;
  generatedAt: string;
  marketEligibilityWarning?: string;
  summary: FeedValidationSummary;
}

/**
 * Validates GS1 GTIN check digit for GTIN-8, GTIN-12 (UPC), GTIN-13 (EAN), or GTIN-14.
 */
export function isValidGtin(raw: string): boolean {
  const digits = raw.replace(/\s+/g, "");
  if (!/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(digits)) {
    return false;
  }
  const nums = digits.split("").map(Number);
  const checkDigit = nums.pop()!;
  let sum = 0;
  for (let i = nums.length - 1, pos = 0; i >= 0; i--, pos++) {
    sum += nums[i] * (pos % 2 === 0 ? 3 : 1);
  }
  const expected = (10 - (sum % 10)) % 10;
  return checkDigit === expected;
}

export function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function escapeTsvCell(value: string): string {
  return value.replace(/[\t\r\n]+/g, " ").trim();
}

export function isValidIsoCurrency(code: string): boolean {
  return /^[A-Z]{3}$/.test(code);
}
