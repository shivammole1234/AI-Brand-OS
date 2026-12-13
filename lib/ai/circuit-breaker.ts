import { AI_ROUTER_DEFAULTS } from "./config";

interface CircuitState {
  failures: number;
  openedAt: number | null;
  permanentlyDisabled: boolean;
  reason?: string;
}

export class CircuitBreaker {
  private states = new Map<string, CircuitState>();

  constructor(
    private failureThreshold = AI_ROUTER_DEFAULTS.circuitBreakerFailureThreshold,
    private cooldownMs = AI_ROUTER_DEFAULTS.circuitBreakerCooldownMs
  ) {}

  isOpen(routeId: string): boolean {
    const state = this.states.get(routeId);
    if (!state) return false;
    if (state.permanentlyDisabled) return true;
    if (state.openedAt === null) return false;

    const elapsed = Date.now() - state.openedAt;
    if (elapsed >= this.cooldownMs) {
      // Half-open: allow one probe attempt
      state.openedAt = null;
      state.failures = Math.max(0, this.failureThreshold - 1);
      return false;
    }
    return true;
  }

  recordSuccess(routeId: string): void {
    this.states.delete(routeId);
  }

  recordFailure(
    routeId: string,
    options: { disable?: boolean; reason?: string } = {}
  ): void {
    const existing = this.states.get(routeId) || {
      failures: 0,
      openedAt: null,
      permanentlyDisabled: false,
    };

    existing.failures += 1;
    existing.reason = options.reason;

    if (options.disable) {
      existing.permanentlyDisabled = true;
      existing.openedAt = Date.now();
    } else if (existing.failures >= this.failureThreshold) {
      existing.openedAt = Date.now();
    }

    this.states.set(routeId, existing);
  }

  reset(): void {
    this.states.clear();
  }

  getSnapshot(): Record<string, CircuitState> {
    return Object.fromEntries(this.states.entries());
  }
}

export const globalCircuitBreaker = new CircuitBreaker();
