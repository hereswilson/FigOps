import type { ValidationIssue } from "./validation";

export const apiRoutes = {
  health: "/api/health",
  authStart: "/api/auth/start",
  authCallback: "/api/auth/callback",
  pluginSession: "/api/plugin/session",
  handoffSync: "/api/handoff/sync",
  providerWebhookEvent: "/api/webhooks/provider-event",
  backendJobs: "/api/jobs",
  realtimeSession: "/api/realtime/session",
  usage: "/api/usage",
  projects: "/v1/projects"
} as const;

export type ApiRoute = (typeof apiRoutes)[keyof typeof apiRoutes];

export const apiRouteBuilders = {
  backendJobStatus: (jobId: string): string =>
    `${apiRoutes.backendJobs}/${encodeURIComponent(jobId)}`
} as const;

export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "invalid-session"
  | "invalid-json"
  | "validation-failed"
  | "payload-too-large"
  | "rate-limited"
  | "not-found"
  | "method-not-allowed"
  | "oauth-not-configured"
  | "storage-not-configured"
  | "internal-error";

export interface ApiErrorEnvelope {
  readonly ok: false;
  readonly error: {
    readonly code: ApiErrorCode;
    readonly message: string;
    readonly issues?: readonly ValidationIssue[];
    readonly correlationId?: string;
  };
}

export interface ApiSuccessEnvelope<T> {
  readonly ok: true;
  readonly data: T;
}

export type ApiEnvelope<T> = ApiSuccessEnvelope<T> | ApiErrorEnvelope;
