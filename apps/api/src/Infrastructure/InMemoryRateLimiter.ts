import type {
  BackendRateLimitDecision,
  BackendRateLimiter,
  BackendRateLimitRequest
} from "../Domain/BackendRequestSecurity";

interface RateLimitBucket {
  readonly resetAtMs: number;
  readonly count: number;
}

export class InMemoryRateLimiter implements BackendRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();

  constructor(
    private readonly options: {
      readonly limit: number;
      readonly windowMs: number;
      readonly now?: () => number;
    }
  ) {}

  async check(request: BackendRateLimitRequest): Promise<BackendRateLimitDecision> {
    const nowMs = this.options.now?.() ?? request.nowMs;
    const current = this.buckets.get(request.key);
    const bucket =
      current && current.resetAtMs > nowMs
        ? current
        : {
            count: 0,
            resetAtMs: nowMs + this.options.windowMs
          };

    if (bucket.count >= this.options.limit) {
      return {
        allowed: false,
        limit: this.options.limit,
        remaining: 0,
        resetAtMs: bucket.resetAtMs,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAtMs - nowMs) / 1000))
      };
    }

    const nextBucket = {
      count: bucket.count + 1,
      resetAtMs: bucket.resetAtMs
    };
    this.buckets.set(request.key, nextBucket);

    return {
      allowed: true,
      limit: this.options.limit,
      remaining: Math.max(0, this.options.limit - nextBucket.count),
      resetAtMs: nextBucket.resetAtMs
    };
  }
}
