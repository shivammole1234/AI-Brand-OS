import crypto from "crypto";
import {
  AIProvider,
  AIRequest,
  AIResponse,
  ModelRouteEntry,
  ProviderName,
} from "./types";
import {
  AI_ROUTER_DEFAULTS,
  DEFAULT_USER_ERROR_MESSAGE,
  getModelPriorityList,
} from "./config";
import { classifyAIError } from "./error-handler";
import { CircuitBreaker, globalCircuitBreaker } from "./circuit-breaker";
import { computeBackoffMs, sleep, withTimeout } from "./fallback-handler";
import { logRouterEvent } from "./logger";
import { GeminiProvider } from "./providers/gemini";
import { GroqProvider } from "./providers/groq";
import { OpenRouterProvider } from "./providers/openrouter";

export interface RouterOptions {
  routes?: ModelRouteEntry[];
  providers?: Partial<Record<ProviderName, AIProvider>>;
  circuitBreaker?: CircuitBreaker;
  maxRetriesPerModel?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  timeoutMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
  validateResponse?: (res: AIResponse) => void;
}

export class AllProvidersFailedError extends Error {
  constructor(
    public readonly requestId: string,
    public readonly attemptedModels: string[],
    public readonly lastReason: string
  ) {
    super(DEFAULT_USER_ERROR_MESSAGE);
    this.name = "AllProvidersFailedError";
  }
}

const DEFAULT_PROVIDERS: Record<ProviderName, AIProvider> = {
  gemini: new GeminiProvider(),
  groq: new GroqProvider(),
  openrouter: new OpenRouterProvider(),
};

export async function routeAIRequest(
  request: AIRequest,
  options: RouterOptions = {}
): Promise<AIResponse> {
  const requestId = request.requestId || `ai_${crypto.randomUUID().slice(0, 8)}`;
  const routes = (options.routes || getModelPriorityList()).filter(
    (r) => r.enabled
  );
  const providers = { ...DEFAULT_PROVIDERS, ...(options.providers || {}) };
  const breaker = options.circuitBreaker || globalCircuitBreaker;
  const maxRetries =
    options.maxRetriesPerModel ?? AI_ROUTER_DEFAULTS.maxRetriesPerModel;
  const baseBackoff =
    options.baseBackoffMs ?? AI_ROUTER_DEFAULTS.baseBackoffMs;
  const maxBackoff = options.maxBackoffMs ?? AI_ROUTER_DEFAULTS.maxBackoffMs;
  const timeoutMs =
    request.timeoutMs ??
    options.timeoutMs ??
    AI_ROUTER_DEFAULTS.requestTimeoutMs;
  const delay = options.sleepFn || sleep;

  if (routes.length === 0) {
    logRouterEvent({
      requestId,
      provider: "router",
      status: "failed",
      fallbackReason: "No AI providers configured",
    });
    throw new AllProvidersFailedError(
      requestId,
      [],
      "No AI providers configured"
    );
  }

  let fallbackReason: string | undefined;
  const attemptedModels: string[] = [];

  for (let i = 0; i < routes.length; i++) {
    const route = routes[i];
    const provider = providers[route.provider];

    if (!provider) continue;

    if (breaker.isOpen(route.id)) {
      logRouterEvent({
        requestId,
        provider: route.provider,
        model: route.model,
        status: "circuit_open",
        fallbackReason: "Circuit breaker open — skipping unavailable provider",
      });
      fallbackReason = `${route.provider}/${route.model} circuit open`;
      continue;
    }

    attemptedModels.push(`${route.provider}/${route.model}`);

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const attemptStart = Date.now();
      try {
        const res = await withTimeout(
          provider.generate(route, { ...request, requestId, timeoutMs }),
          timeoutMs
        );

        if (!res.text || !res.text.trim()) {
          throw new Error("Malformed or empty response from provider");
        }

        if (options.validateResponse) {
          options.validateResponse(res);
        }

        breaker.recordSuccess(route.id);

        const finalRes: AIResponse = {
          ...res,
          requestId,
          latencyMs: Date.now() - attemptStart,
          fallbackUsed: i > 0,
          fallbackReason: i > 0 ? fallbackReason : undefined,
        };

        logRouterEvent({
          requestId,
          provider: route.provider,
          model: route.model,
          attempt: attempt + 1,
          status: "success",
          statusCode: 200,
          latencyMs: finalRes.latencyMs,
          fallbackReason: finalRes.fallbackReason,
          finalProvider: route.provider,
          finalModel: route.model,
        });

        return finalRes;
      } catch (err) {
        const classified = classifyAIError(err);
        const latencyMs = Date.now() - attemptStart;

        if (classified.kind === "bad_request") {
          logRouterEvent({
            requestId,
            provider: route.provider,
            model: route.model,
            attempt: attempt + 1,
            status: "failed",
            statusCode: 400,
            latencyMs,
            fallbackReason: classified.safeMessage,
          });
          throw new Error(classified.safeMessage);
        }

        const shouldRetry =
          classified.retryable && attempt < maxRetries && !classified.disableProvider;

        if (shouldRetry) {
          const waitMs = computeBackoffMs(
            attempt,
            classified.retryAfterMs,
            baseBackoff,
            maxBackoff
          );
          logRouterEvent({
            requestId,
            provider: route.provider,
            model: route.model,
            attempt: attempt + 1,
            status: "retry",
            statusCode: classified.statusCode,
            latencyMs,
            fallbackReason: `${classified.safeMessage}; retrying in ${waitMs}ms`,
          });
          await delay(waitMs);
          continue;
        }

        breaker.recordFailure(route.id, {
          disable: classified.disableProvider,
          reason: classified.safeMessage,
        });

        fallbackReason = `${route.provider}/${route.model}: ${classified.safeMessage}`;

        logRouterEvent({
          requestId,
          provider: route.provider,
          model: route.model,
          attempt: attempt + 1,
          status: "fallback",
          statusCode: classified.statusCode,
          latencyMs,
          fallbackReason,
        });

        // Break inner retry loop and cascade to next configured provider
        break;
      }
    }
  }

  logRouterEvent({
    requestId,
    provider: "router",
    status: "failed",
    fallbackReason: fallbackReason || "All providers failed",
  });

  throw new AllProvidersFailedError(
    requestId,
    attemptedModels,
    fallbackReason || "All providers failed"
  );
}
