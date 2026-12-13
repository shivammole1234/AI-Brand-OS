import { ClassifiedAIError } from "./types";

function extractStatusCode(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const obj = err as Record<string, unknown>;
  if (typeof obj.status === "number") return obj.status;
  if (typeof obj.statusCode === "number") return obj.statusCode;
  if (typeof obj.code === "number") return obj.code;

  const msg = typeof obj.message === "string" ? obj.message : "";
  const match = msg.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : undefined;
}

function extractRetryAfterMs(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const obj = err as Record<string, unknown>;
  const headers = obj.headers as
    | { get?: (k: string) => string | null }
    | Record<string, string>
    | undefined;

  let raw: string | null | undefined;
  if (headers && typeof headers.get === "function") {
    raw = headers.get("retry-after");
  } else if (headers && typeof headers === "object") {
    raw =
      (headers as Record<string, string>)["retry-after"] ||
      (headers as Record<string, string>)["Retry-After"];
  }
  if (!raw && typeof obj.retryAfterMs === "number") return obj.retryAfterMs;
  if (!raw) return undefined;

  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 10_000); // cap wait to avoid hanging requests
  }
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    return Math.min(Math.max(0, dateMs - Date.now()), 10_000);
  }
  return undefined;
}

export function classifyAIError(err: unknown): ClassifiedAIError {
  const msg = err instanceof Error ? err.message : String(err || "Unknown error");
  const lower = msg.toLowerCase();
  const statusCode = extractStatusCode(err);

  if (
    lower.includes("abort") ||
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    (err instanceof Error && err.name === "AbortError")
  ) {
    return {
      kind: "timeout",
      statusCode: 408,
      retryable: false,
      shouldFallback: true,
      disableProvider: false,
      safeMessage: "Request timed out",
    };
  }

  if (
    statusCode === 401 ||
    statusCode === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("invalid api key") ||
    lower.includes("permission_denied") ||
    lower.includes("unauthorized")
  ) {
    return {
      kind: "auth_error",
      statusCode: statusCode || 401,
      retryable: false,
      shouldFallback: true,
      disableProvider: true, // Stop repeatedly calling misconfigured provider
      safeMessage: "Provider authentication or configuration error",
    };
  }

  if (statusCode === 400 || lower.includes("invalid_argument")) {
    return {
      kind: "bad_request",
      statusCode: 400,
      retryable: false,
      shouldFallback: false, // Do not blindly fallback on invalid request
      disableProvider: false,
      safeMessage: "Invalid AI request payload",
    };
  }

  if (statusCode === 404 || lower.includes("not_found") || lower.includes("no longer available")) {
    return {
      kind: "not_found",
      statusCode: 404,
      retryable: false,
      shouldFallback: true,
      disableProvider: true,
      safeMessage: "Model unavailable or deprecated",
    };
  }

  if (statusCode === 429 || lower.includes("resource_exhausted") || lower.includes("rate limit")) {
    return {
      kind: "rate_limit",
      statusCode: 429,
      retryable: true,
      shouldFallback: true,
      disableProvider: false,
      retryAfterMs: extractRetryAfterMs(err),
      safeMessage: "Rate limit or quota exceeded (429)",
    };
  }

  if (statusCode === 503 || lower.includes("service_unavailable") || lower.includes("overloaded")) {
    return {
      kind: "service_unavailable",
      statusCode: 503,
      retryable: true,
      shouldFallback: true,
      disableProvider: false,
      safeMessage: "Service temporarily unavailable / overloaded (503)",
    };
  }

  if (statusCode === 500 || statusCode === 502 || statusCode === 504) {
    return {
      kind: "server_error",
      statusCode,
      retryable: true,
      shouldFallback: true,
      disableProvider: false,
      safeMessage: `Upstream provider server error (${statusCode})`,
    };
  }

  if (lower.includes("malformed") || lower.includes("non-json") || lower.includes("empty response")) {
    return {
      kind: "malformed_response",
      retryable: false,
      shouldFallback: true,
      disableProvider: false,
      safeMessage: "Malformed or empty model response",
    };
  }

  if (lower.includes("fetch failed") || lower.includes("econnreset") || lower.includes("enotfound")) {
    return {
      kind: "network_error",
      retryable: true,
      shouldFallback: true,
      disableProvider: false,
      safeMessage: "Network error reaching AI provider",
    };
  }

  return {
    kind: "unknown",
    statusCode,
    retryable: false,
    shouldFallback: true,
    disableProvider: false,
    safeMessage: "Unexpected provider error",
  };
}
