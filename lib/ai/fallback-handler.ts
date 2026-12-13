import { AI_ROUTER_DEFAULTS } from "./config";

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function computeBackoffMs(
  attempt: number,
  retryAfterMs?: number,
  baseMs = AI_ROUTER_DEFAULTS.baseBackoffMs,
  maxMs = AI_ROUTER_DEFAULTS.maxBackoffMs
): number {
  if (typeof retryAfterMs === "number" && retryAfterMs > 0) {
    return Math.min(retryAfterMs, maxMs);
  }
  const exp = baseMs * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 120);
  return Math.min(exp + jitter, maxMs);
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Request timed out after ${timeoutMs}ms`);
      err.name = "AbortError";
      reject(err);
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
