interface AttemptState {
  failures: number;
  blockedUntil: number;
  expiresAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfter: number;
}

const WINDOW_MS = 15 * 60 * 1000;
const BASE_DELAY_MS = 5000;
const MAX_DELAY_MS = 15 * 60 * 1000;

export class LoginBackoff {
  private attempts = new Map<string, AttemptState>();

  check(key: string, now = Date.now()): RateLimitResult {
    const state = this.attempts.get(key);
    if (!state || state.expiresAt <= now) {
      this.attempts.delete(key);
      return { allowed: true, retryAfter: 0 };
    }

    if (state.blockedUntil > now) {
      return {
        allowed: false,
        retryAfter: Math.ceil((state.blockedUntil - now) / 1000)
      };
    }

    return { allowed: true, retryAfter: 0 };
  }

  recordFailure(key: string, now = Date.now()): number {
    const current = this.attempts.get(key);
    const failures = (current?.expiresAt && current.expiresAt > now ? current.failures : 0) + 1;
    const delay = Math.min(BASE_DELAY_MS * 2 ** (failures - 1), MAX_DELAY_MS);

    this.attempts.set(key, {
      failures,
      blockedUntil: now + delay,
      expiresAt: now + WINDOW_MS
    });

    return Math.ceil(delay / 1000);
  }

  reset(key: string): void {
    this.attempts.delete(key);
  }
}
