import {
  ContentValidationIssue,
  ContentValidationResult,
  ProductRecord,
} from "../types";
import { isValidHttpUrl } from "../schema/approval";

const UNSUPPORTED_HEALTH_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\bcures?\b|\bpermanent cure\b/i, label: "medical cure claim" },
  { regex: /\btreats?\s+(eczema|psoriasis|acne|dermatitis|infection|disease)/i, label: "medical treatment claim" },
  { regex: /\bclinically proven\b|\bdermatologist proven\b/i, label: "unverified clinical proof claim" },
  { regex: /\b100%\s*(guaranteed|effective|safe|cure)/i, label: "absolute guarantee claim" },
  { regex: /\bfda approved\b/i, label: "regulatory approval claim" },
];

export function validateContentAsset(params: {
  body: string;
  sourceFactFields: string[];
  missingFacts: string[];
  product?: ProductRecord;
}): ContentValidationResult {
  const issues: ContentValidationIssue[] = [];
  const text = (params.body || "").trim();

  // 1. Empty or very short
  if (!text) {
    issues.push({
      code: "EMPTY_CONTENT",
      severity: "error",
      message: "Content body is empty.",
    });
  } else if (text.length < 40) {
    issues.push({
      code: "TOO_SHORT",
      severity: "warning",
      message: "Content is very short (< 40 characters).",
    });
  }

  // 2. Unsupported medical / safety / efficacy claims
  for (const rule of UNSUPPORTED_HEALTH_PATTERNS) {
    if (rule.regex.test(text)) {
      issues.push({
        code: "UNSUPPORTED_CLAIM",
        severity: "error",
        message: `Contains potentially unsupported ${rule.label}. Verify evidence or remove before approval.`,
      });
    }
  }

  // 3. Invalid URLs embedded in content
  const urlMatches = text.match(/https?:\/\/[^\s)>\]]+/g) || [];
  for (const url of urlMatches) {
    const cleaned = url.replace(/[.,;]+$/, "");
    if (!isValidHttpUrl(cleaned)) {
      issues.push({
        code: "INVALID_URL",
        severity: "error",
        message: `Invalid URL detected: ${cleaned}`,
      });
    }
  }

  // 4. Duplicate sentence detection
  const sentences = text
    .split(/[.!?]\s+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 20);
  const seenSentences = new Set<string>();
  for (const s of sentences) {
    if (seenSentences.has(s)) {
      issues.push({
        code: "DUPLICATE_CONTENT",
        severity: "warning",
        message: "Repeated sentence detected in generated content.",
      });
      break;
    }
    seenSentences.add(s);
  }

  // 5. Excessive keyword repetition
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length >= 5);
  if (words.length >= 30) {
    const counts = new Map<string, number>();
    for (const w of words) counts.set(w, (counts.get(w) || 0) + 1);
    for (const [word, count] of counts.entries()) {
      if (count / words.length > 0.14) {
        issues.push({
          code: "KEYWORD_STUFFING",
          severity: "warning",
          message: `Word "${word}" repeats heavily (${count} times). Keep copy natural.`,
        });
        break;
      }
    }
  }

  // 6. Contradiction with verified product price
  if (params.product && params.product.price > 0) {
    const priceMatches = text.replace(/,/g, "").match(/₹\s*(\d{2,6})/g) || [];
    for (const m of priceMatches) {
      const quoted = Number(m.replace(/[^0-9]/g, ""));
      if (quoted > 0 && quoted !== params.product.price) {
        issues.push({
          code: "PRICE_CONTRADICTION",
          severity: "error",
          message: `Quoted price ₹${quoted} contradicts verified Shopify price ₹${params.product.price}.`,
        });
        break;
      }
    }
  }

  // 7. Missing verified source facts
  if (params.sourceFactFields.length === 0) {
    issues.push({
      code: "NO_VERIFIED_SOURCES",
      severity: "warning",
      message: "No verified source facts available; review carefully before approving.",
    });
  }

  const hasErrors = issues.some((i) => i.severity === "error");
  const classification: ContentValidationResult["classification"] =
    params.sourceFactFields.length === 0
      ? "insufficient_facts"
      : issues.length > 0 || params.missingFacts.length > 0
      ? "requires_confirmation"
      : "verified_facts_only";

  return {
    valid: !hasErrors,
    classification,
    issues,
    checkedAt: new Date().toISOString(),
  };
}
