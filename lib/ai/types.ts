export type ProviderName = "gemini" | "groq" | "openrouter";

export interface ConversationMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIRequest {
  prompt: string;
  systemInstruction?: string;
  history?: ConversationMessage[];
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
  useSearchGrounding?: boolean;
  timeoutMs?: number;
  requestId?: string;
}

export interface AIGroundingSource {
  title: string;
  url: string;
  domain: string;
}

export interface AIUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface AIResponse {
  text: string;
  provider: ProviderName;
  model: string;
  latencyMs: number;
  requestId: string;
  usedSearchGrounding: boolean;
  citedUrls: AIGroundingSource[];
  groundingQueries: string[];
  usage?: AIUsage;
  fallbackUsed: boolean;
  fallbackReason?: string;
}

export interface ModelRouteEntry {
  id: string;
  provider: ProviderName;
  model: string;
  apiKeyEnv: string;
  enabled: boolean;
  supportsSearchGrounding: boolean;
  supportsJsonMode: boolean;
  estimatedCostPer1kTokensUsd: number;
}

export interface AIProvider {
  readonly name: ProviderName;
  generate(entry: ModelRouteEntry, request: AIRequest): Promise<AIResponse>;
}

export type AIErrorKind =
  | "rate_limit" // 429
  | "service_unavailable" // 503
  | "server_error" // 500, 502, 504
  | "timeout"
  | "auth_error" // 401, 403, invalid API key
  | "bad_request" // 400
  | "not_found" // 404 (deprecated/unavailable model)
  | "malformed_response"
  | "network_error"
  | "unknown";

export interface ClassifiedAIError {
  kind: AIErrorKind;
  statusCode?: number;
  retryable: boolean;
  shouldFallback: boolean;
  disableProvider: boolean;
  retryAfterMs?: number;
  safeMessage: string;
}

export interface RouterLogEntry {
  timestamp: string;
  requestId: string;
  provider: ProviderName | "router";
  model?: string;
  attempt?: number;
  status: "success" | "retry" | "fallback" | "circuit_open" | "failed";
  statusCode?: number;
  latencyMs?: number;
  fallbackReason?: string;
  finalProvider?: ProviderName;
  finalModel?: string;
}
