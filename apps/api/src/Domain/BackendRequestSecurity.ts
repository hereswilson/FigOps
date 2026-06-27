import type { ApiErrorCode } from "@figops/contracts";

export interface BackendRequestContext {
  readonly corsAllowOrigin?: string;
  readonly correlationId: string;
  readonly startedAtMs: number;
}

export interface BackendRateLimitRequest {
  readonly key: string;
  readonly method: string;
  readonly path: string;
  readonly nowMs: number;
}

export interface BackendRateLimitDecision {
  readonly allowed: boolean;
  readonly limit: number;
  readonly remaining: number;
  readonly retryAfterSeconds?: number;
  readonly resetAtMs: number;
}

export interface BackendRateLimiter {
  readonly check: (request: BackendRateLimitRequest) => Promise<BackendRateLimitDecision>;
}

interface BackendRequestObservation {
  readonly correlationId: string;
  readonly method: string;
  readonly path: string;
  readonly route: string;
  readonly status: number;
  readonly durationMs: number;
  readonly errorCode?: ApiErrorCode;
}

export interface BackendRequestObserver {
  readonly record: (observation: BackendRequestObservation) => void | Promise<void>;
}

export const redactBackendDiagnosticText = (input: string): string =>
  input
    .replace(/bearer\s+[a-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/(token|secret|password|credential|authorization)=([^&\s]+)/gi, "$1=[redacted]")
    .replace(
      /(["']?)(token|secret|password|credential|authorization)\1\s*:\s*["'][^"']+["']/gi,
      '$1$2$1: "[redacted]"'
    );
