/** Requests per key per minute. An AI asking a question makes a handful. */
export const MCP_REQUESTS_PER_MINUTE = 120;
/** Wrong or revoked keys per address per minute before that address is told to wait. */
export const MCP_FAILED_KEYS_PER_MINUTE = 30;

/**
 * A fixed-window counter per key, kept in memory (a restart starts again).
 * Returns false once a key has used its requests for the current minute.
 */
export class RequestLimiter {
  private readonly windows = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs = 60_000,
  ) {}

  take(key: string, now = Date.now()): boolean {
    const window = this.windows.get(key);
    if (!window || now - window.start >= this.windowMs) {
      if (this.windows.size > 10_000) this.prune(now);
      this.windows.set(key, { start: now, count: 1 });
      return true;
    }
    if (window.count >= this.limit) return false;
    window.count += 1;
    return true;
  }

  /** Whether a key has used its requests for the current window, without counting one. */
  spent(key: string, now = Date.now()): boolean {
    const window = this.windows.get(key);
    return Boolean(window && now - window.start < this.windowMs && window.count >= this.limit);
  }

  /** Whole seconds until the key's window starts again (at least 1), for a Retry-After header. */
  retryAfterSeconds(key: string, now = Date.now()): number {
    const window = this.windows.get(key);
    if (!window) return 1;
    return Math.max(1, Math.ceil((window.start + this.windowMs - now) / 1000));
  }

  private prune(now: number): void {
    for (const [key, window] of this.windows) {
      if (now - window.start >= this.windowMs) this.windows.delete(key);
    }
  }
}
