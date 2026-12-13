import assert from "assert/strict";
import {
  AllProvidersFailedError,
  CircuitBreaker,
  DEFAULT_USER_ERROR_MESSAGE,
  routeAIRequest,
} from "../lib/ai";
import type { AIProvider, AIResponse, ModelRouteEntry } from "../lib/ai/types";

const ROUTES: ModelRouteEntry[] = [
  {
    id: "gemini-primary",
    provider: "gemini",
    model: "gemini-3.5-flash-lite",
    apiKeyEnv: "GEMINI_API_KEY",
    enabled: true,
    supportsSearchGrounding: true,
    supportsJsonMode: true,
    estimatedCostPer1kTokensUsd: 0,
  },
  {
    id: "groq-fallback",
    provider: "groq",
    model: "llama-3.3-70b-versatile",
    apiKeyEnv: "GROQ_API_KEY",
    enabled: true,
    supportsSearchGrounding: false,
    supportsJsonMode: true,
    estimatedCostPer1kTokensUsd: 0,
  },
  {
    id: "openrouter-fallback",
    provider: "openrouter",
    model: "meta-llama/llama-3.3-70b-instruct:free",
    apiKeyEnv: "OPENROUTER_API_KEY",
    enabled: true,
    supportsSearchGrounding: false,
    supportsJsonMode: true,
    estimatedCostPer1kTokensUsd: 0,
  },
];

function ok(provider: AIResponse["provider"], model: string, text = "OK"): AIResponse {
  return {
    text,
    provider,
    model,
    latencyMs: 5,
    requestId: "test",
    usedSearchGrounding: false,
    citedUrls: [],
    groundingQueries: [],
    fallbackUsed: false,
  };
}

function httpErr(status: number, msg: string, retryAfterMs?: number): Error {
  const err = new Error(msg) as Error & { status?: number; retryAfterMs?: number };
  err.status = status;
  if (retryAfterMs !== undefined) err.retryAfterMs = retryAfterMs;
  return err;
}

const noSleep = async () => {};

async function runTests() {
  const passed: string[] = [];

  // 1. Primary Gemini succeeds
  {
    const res = await routeAIRequest(
      { prompt: "hello" },
      {
        routes: ROUTES,
        circuitBreaker: new CircuitBreaker(),
        sleepFn: noSleep,
        providers: {
          gemini: { name: "gemini", generate: async () => ok("gemini", "gemini-3.5-flash-lite", "Primary OK") },
          groq: { name: "groq", generate: async () => { throw new Error("Should not be called"); } },
          openrouter: { name: "openrouter", generate: async () => { throw new Error("Should not be called"); } },
        },
      }
    );
    assert.equal(res.provider, "gemini");
    assert.equal(res.fallbackUsed, false);
    passed.push("1. Primary Gemini succeeds without calling fallbacks");
  }

  // 2. Primary returns 503, secondary succeeds
  {
    let geminiCalls = 0;
    const res = await routeAIRequest(
      { prompt: "hello" },
      {
        routes: ROUTES,
        circuitBreaker: new CircuitBreaker(),
        maxRetriesPerModel: 1,
        sleepFn: noSleep,
        providers: {
          gemini: { name: "gemini", generate: async () => { geminiCalls++; throw httpErr(503, "503 SERVICE_UNAVAILABLE"); } },
          groq: { name: "groq", generate: async () => ok("groq", "llama-3.3-70b-versatile", "Groq OK") },
        },
      }
    );
    assert.equal(geminiCalls, 2); // 1 initial + 1 retry
    assert.equal(res.provider, "groq");
    assert.equal(res.fallbackUsed, true);
    passed.push("2. Primary 503 retries briefly, then falls back to secondary");
  }

  // 3. Primary returns 429 with Retry-After, fallback succeeds
  {
    const delays: number[] = [];
    const res = await routeAIRequest(
      { prompt: "hello" },
      {
        routes: ROUTES,
        circuitBreaker: new CircuitBreaker(),
        maxRetriesPerModel: 1,
        sleepFn: async (ms) => { delays.push(ms); },
        providers: {
          gemini: { name: "gemini", generate: async () => { throw httpErr(429, "429 RESOURCE_EXHAUSTED", 250); } },
          groq: { name: "groq", generate: async () => ok("groq", "llama-3.3-70b-versatile", "Groq OK") },
        },
      }
    );
    assert.equal(delays[0], 250);
    assert.equal(res.provider, "groq");
    passed.push("3. Primary 429 respects Retry-After, then falls back");
  }

  // 4. First two fail, third succeeds
  {
    const res = await routeAIRequest(
      { prompt: "hello" },
      {
        routes: ROUTES,
        circuitBreaker: new CircuitBreaker(),
        maxRetriesPerModel: 0,
        sleepFn: noSleep,
        providers: {
          gemini: { name: "gemini", generate: async () => { throw httpErr(500, "500 INTERNAL"); } },
          groq: { name: "groq", generate: async () => { throw httpErr(502, "502 BAD GATEWAY"); } },
          openrouter: { name: "openrouter", generate: async () => ok("openrouter", "llama-3.3-70b-instruct:free", "OR OK") },
        },
      }
    );
    assert.equal(res.provider, "openrouter");
    assert.equal(res.fallbackUsed, true);
    passed.push("4. First two providers fail, third (OpenRouter) succeeds");
  }

  // 5. All providers fail -> friendly error
  {
    await assert.rejects(
      () =>
        routeAIRequest(
          { prompt: "hello" },
          {
            routes: ROUTES,
            circuitBreaker: new CircuitBreaker(),
            maxRetriesPerModel: 0,
            sleepFn: noSleep,
            providers: {
              gemini: { name: "gemini", generate: async () => { throw httpErr(503, "503"); } },
              groq: { name: "groq", generate: async () => { throw httpErr(429, "429"); } },
              openrouter: { name: "openrouter", generate: async () => { throw httpErr(504, "504"); } },
            },
          }
        ),
      (err: unknown) =>
        err instanceof AllProvidersFailedError &&
        err.message === DEFAULT_USER_ERROR_MESSAGE
    );
    passed.push("5. All providers fail returns exact friendly user message");
  }

  // 6. Invalid API key opens circuit permanently & falls back
  {
    const cb = new CircuitBreaker();
    let geminiCalls = 0;
    const providers: Record<string, AIProvider> = {
      gemini: { name: "gemini", generate: async () => { geminiCalls++; throw httpErr(401, "API_KEY_INVALID"); } },
      groq: { name: "groq", generate: async () => ok("groq", "llama-3.3-70b-versatile") },
    };
    await routeAIRequest({ prompt: "1" }, { routes: ROUTES, circuitBreaker: cb, sleepFn: noSleep, providers });
    await routeAIRequest({ prompt: "2" }, { routes: ROUTES, circuitBreaker: cb, sleepFn: noSleep, providers });
    assert.equal(geminiCalls, 1); // Skipped on second request via circuit breaker
    passed.push("6. Invalid API key disables provider via circuit breaker");
  }

  // 7. Request timeout falls back
  {
    const res = await routeAIRequest(
      { prompt: "hello", timeoutMs: 30 },
      {
        routes: ROUTES,
        circuitBreaker: new CircuitBreaker(),
        maxRetriesPerModel: 0,
        sleepFn: noSleep,
        providers: {
          gemini: {
            name: "gemini",
            generate: () => new Promise((resolve) => setTimeout(() => resolve(ok("gemini", "slow")), 200)),
          },
          groq: { name: "groq", generate: async () => ok("groq", "fast") },
        },
      }
    );
    assert.equal(res.provider, "groq");
    passed.push("7. Request timeout triggers immediate fallback");
  }

  // 8. Malformed AI response triggers fallback via validateResponse
  {
    const res = await routeAIRequest(
      { prompt: "give json", jsonMode: true },
      {
        routes: ROUTES,
        circuitBreaker: new CircuitBreaker(),
        maxRetriesPerModel: 0,
        sleepFn: noSleep,
        validateResponse: (r) => { JSON.parse(r.text); },
        providers: {
          gemini: { name: "gemini", generate: async () => ok("gemini", "bad", "not valid json") },
          groq: { name: "groq", generate: async () => ok("groq", "good", '[{"question":"q","answer":"a"}]') },
        },
      }
    );
    assert.equal(res.provider, "groq");
    passed.push("8. Malformed JSON response triggers fallback");
  }

  // 9. Concurrent user requests succeed independently
  {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        routeAIRequest(
          { prompt: `q${idx}` },
          {
            routes: ROUTES,
            circuitBreaker: new CircuitBreaker(),
            sleepFn: noSleep,
            providers: {
              gemini: { name: "gemini", generate: async () => ok("gemini", "gemini-3.5-flash-lite", `ans${idx}`) },
            },
          }
        )
      )
    );
    assert.equal(results.length, 10);
    assert.ok(results.every((r, i) => r.text === `ans${i}`));
    passed.push("9. Concurrent user requests (10 parallel) succeed cleanly");
  }

  // 10. 400 Bad Request does not blindly fallback
  {
    let groqCalled = false;
    await assert.rejects(
      () =>
        routeAIRequest(
          { prompt: "bad" },
          {
            routes: ROUTES,
            circuitBreaker: new CircuitBreaker(),
            sleepFn: noSleep,
            providers: {
              gemini: { name: "gemini", generate: async () => { throw httpErr(400, "400 INVALID_ARGUMENT"); } },
              groq: { name: "groq", generate: async () => { groqCalled = true; return ok("groq", "x"); } },
            },
          }
        ),
      /Invalid AI request/
    );
    assert.equal(groqCalled, false);
    passed.push("10. 400 Bad Request stops without blind fallback");
  }

  console.log("\n=== AI ROUTER MOCKED TEST RESULTS ===");
  for (const line of passed) console.log("PASS:", line);
  console.log(`Total: ${passed.length}/10 passed`);
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
