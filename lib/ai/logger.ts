import { RouterLogEntry } from "./types";

const MAX_RECENT_LOGS = 200;
const recentLogs: RouterLogEntry[] = [];

export function logRouterEvent(entry: Omit<RouterLogEntry, "timestamp">): void {
  const full: RouterLogEntry = {
    timestamp: new Date().toISOString(),
    ...entry,
  };

  recentLogs.unshift(full);
  if (recentLogs.length > MAX_RECENT_LOGS) {
    recentLogs.length = MAX_RECENT_LOGS;
  }

  // Structured log line — never includes API keys, passwords, or raw user prompts
  console.info(JSON.stringify({ service: "ai-model-router", ...full }));
}

export function getRecentRouterLogs(limit = 50): RouterLogEntry[] {
  return recentLogs.slice(0, limit);
}
