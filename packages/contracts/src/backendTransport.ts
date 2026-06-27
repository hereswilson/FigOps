import {
  isRecord,
  issue,
  type RuntimeSchema,
  type ValidationResult
} from "./validation";

export type BackendTransportKind =
  | "rest"
  | "graphql"
  | "webhook"
  | "queue"
  | "websocket"
  | "sse"
  | "polling"
  | "http-long-polling"
  | "webrtc"
  | "grpc"
  | "grpc-streaming"
  | "amqp"
  | "wamp"
  | "webtransport";

export type BackendFeatureTransport =
  | "plugin-command-query"
  | "external-provider-events"
  | "background-sync-work"
  | "open-plugin-live-progress"
  | "aggregated-read-dashboard"
  | "live-co-review";

export interface BackendFeatureTransportDecision {
  readonly feature: BackendFeatureTransport;
  readonly primary: BackendTransportKind;
  readonly companions: readonly BackendTransportKind[];
  readonly fallback?: BackendTransportKind;
  readonly rationale: string;
}

export const backendFeatureTransportDecisions: readonly BackendFeatureTransportDecision[] = [
  {
    feature: "plugin-command-query",
    primary: "rest",
    companions: [],
    rationale: "Figma plugin command/query calls need simple HTTPS requests and manifest-gated domains."
  },
  {
    feature: "external-provider-events",
    primary: "webhook",
    companions: ["queue"],
    rationale: "ADO/Jira/source-control changes arrive at Cloudflare, then async processing absorbs retries."
  },
  {
    feature: "background-sync-work",
    primary: "queue",
    companions: ["rest"],
    fallback: "polling",
    rationale: "Provider sync and handoff pushes need durable backend work plus plugin-visible job status."
  },
  {
    feature: "open-plugin-live-progress",
    primary: "websocket",
    companions: ["queue"],
    fallback: "polling",
    rationale: "Open plugin sessions can receive live progress through Durable Objects, with polling fallback."
  },
  {
    feature: "aggregated-read-dashboard",
    primary: "rest",
    companions: ["graphql"],
    rationale: "REST remains default; GraphQL is reserved for complex read models where it reduces overfetching."
  },
  {
    feature: "live-co-review",
    primary: "websocket",
    companions: ["webrtc"],
    rationale: "WebRTC is reserved for future media/co-review features, not normal handoff sync."
  }
] as const;

export type BackendJobKind = "handoff-sync" | "provider-webhook";

export type BackendJobStatus = "queued" | "running" | "succeeded" | "failed";

export interface BackendJobStatusResponse {
  readonly jobId: string;
  readonly kind: BackendJobKind;
  readonly status: BackendJobStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly message?: string;
}

export interface ProviderWebhookEventRequest {
  readonly provider: string;
  readonly eventType: string;
  readonly externalId?: string;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface ProviderWebhookEventResponse {
  readonly status: "queued";
  readonly jobId: string;
}

const idPattern = /^job_[A-Za-z0-9_-]{3,128}$/;
const providerPattern = /^[a-z0-9][a-z0-9-]{1,80}$/;
const eventTypePattern = /^[A-Za-z0-9._:-]{1,120}$/;
const externalIdPattern = /^[A-Za-z0-9._:/#-]{1,200}$/;
const isoDatePattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const jobKinds: readonly BackendJobKind[] = ["handoff-sync", "provider-webhook"];
const jobStatuses: readonly BackendJobStatus[] = ["queued", "running", "succeeded", "failed"];

export const providerWebhookEventRequestSchema: RuntimeSchema<ProviderWebhookEventRequest> = {
  parse(input): ValidationResult<ProviderWebhookEventRequest> {
    if (!isRecord(input)) {
      return {
        ok: false,
        issues: [issue("body", "type", "Webhook event request must be an object.")]
      };
    }

    const issues = [
      ...stringPatternIssue(input.provider, "provider", providerPattern),
      ...stringPatternIssue(input.eventType, "eventType", eventTypePattern),
      ...optionalStringPatternIssue(input.externalId, "externalId", externalIdPattern),
      ...payloadIssue(input.payload)
    ];

    if (issues.length > 0) {
      return {
        ok: false,
        issues
      };
    }

    return {
      ok: true,
      value: {
        provider: input.provider as string,
        eventType: input.eventType as string,
        ...(typeof input.externalId === "string" ? { externalId: input.externalId } : {}),
        payload: input.payload as Readonly<Record<string, unknown>>
      }
    };
  }
};

export const backendJobStatusResponseSchema: RuntimeSchema<BackendJobStatusResponse> = {
  parse(input): ValidationResult<BackendJobStatusResponse> {
    if (!isRecord(input)) {
      return {
        ok: false,
        issues: [issue("body", "type", "Backend job status response must be an object.")]
      };
    }

    const issues = [
      ...stringPatternIssue(input.jobId, "jobId", idPattern),
      ...picklistIssue(input.kind, "kind", jobKinds),
      ...picklistIssue(input.status, "status", jobStatuses),
      ...stringPatternIssue(input.createdAt, "createdAt", isoDatePattern),
      ...stringPatternIssue(input.updatedAt, "updatedAt", isoDatePattern),
      ...optionalStringLengthIssue(input.message, "message", 2_000)
    ];

    if (issues.length > 0) {
      return {
        ok: false,
        issues
      };
    }

    return {
      ok: true,
      value: {
        jobId: input.jobId as string,
        kind: input.kind as BackendJobKind,
        status: input.status as BackendJobStatus,
        createdAt: input.createdAt as string,
        updatedAt: input.updatedAt as string,
        ...(typeof input.message === "string" ? { message: input.message } : {})
      }
    };
  }
};

const stringPatternIssue = (
  value: unknown,
  path: string,
  pattern: RegExp
) =>
  typeof value === "string" && pattern.test(value.trim())
    ? []
    : [issue(path, typeof value === "string" ? "format" : "type", `${path} is invalid.`)];

const optionalStringPatternIssue = (
  value: unknown,
  path: string,
  pattern: RegExp
) => (value === undefined ? [] : stringPatternIssue(value, path, pattern));

const optionalStringLengthIssue = (value: unknown, path: string, maxLength: number) => {
  if (value === undefined) {
    return [];
  }

  if (typeof value !== "string") {
    return [issue(path, "type", `${path} must be a string.`)];
  }

  return value.length <= maxLength
    ? []
    : [issue(path, "max-length", `${path} is too long.`)];
};

const payloadIssue = (value: unknown) =>
  isRecord(value) ? [] : [issue("payload", "type", "Webhook payload must be an object.")];

const picklistIssue = <T extends string>(
  value: unknown,
  path: string,
  allowedValues: readonly T[]
) =>
  typeof value === "string" && allowedValues.includes(value as T)
    ? []
    : [issue(path, "format", `${path} is not supported.`)];
