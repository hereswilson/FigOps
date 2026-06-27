import type {
  BackendJobKind,
  BackendJobStatus,
  BillingPlanName
} from "@figops/contracts";
import type { BackendRequestContext } from "./BackendRequestSecurity";

export interface PluginSession {
  readonly sessionId: string;
  readonly figmaUserId: string;
  readonly figmaFileKey: string;
  readonly licensePlan: BillingPlanName;
  readonly expiresAt: Date;
}

export interface UsageEvent {
  readonly id: string;
  readonly sessionId: string;
  readonly eventName: string;
  readonly occurredAt: Date;
}

export interface GeneratedAssetInput {
  readonly key: string;
  readonly text: string;
  readonly contentType: string;
}

export interface GeneratedAsset {
  readonly key: string;
  readonly contentType: string;
}

export interface BackendJobRecord {
  readonly jobId: string;
  readonly kind: BackendJobKind;
  readonly status: BackendJobStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly message?: string;
}

export interface BackendQueuedWork {
  readonly jobId: string;
  readonly kind: BackendJobKind;
  readonly payload: unknown;
}

export interface PluginSessionRepository {
  readonly createSession: (input: PluginSession) => Promise<PluginSession>;
  readonly getSession: (sessionId: string) => Promise<PluginSession | null>;
}

export interface UsageEventRepository {
  readonly recordUsage: (input: UsageEvent) => Promise<UsageEvent>;
}

export interface GeneratedAssetRepository {
  readonly putGeneratedAsset: (input: GeneratedAssetInput) => Promise<GeneratedAsset>;
}

export interface BackendJobStatusRepository {
  readonly putBackendJob: (input: BackendJobRecord) => Promise<BackendJobRecord>;
  readonly getBackendJob: (jobId: string) => Promise<BackendJobRecord | null>;
}

export interface BackendWorkQueue {
  readonly enqueue: (input: BackendQueuedWork) => Promise<void>;
}

export interface BackendRealtimeConnectionRequest {
  readonly request: Request;
  readonly sessionId?: string;
  readonly jobId?: string;
  readonly context: BackendRequestContext;
}

export interface BackendRealtimeHub {
  readonly connect: (input: BackendRealtimeConnectionRequest) => Promise<Response>;
}

export interface BackendStateRepository
  extends PluginSessionRepository,
    UsageEventRepository,
    GeneratedAssetRepository {}

export class BackendStateStorageNotConfiguredError extends Error {
  constructor() {
    super("Backend state storage is not configured for this API environment.");
    this.name = "BackendStateStorageNotConfiguredError";
  }
}

export class InvalidPluginSessionError extends Error {
  constructor(message = "Plugin session is missing, expired, or invalid.") {
    super(message);
    this.name = "InvalidPluginSessionError";
  }
}

export class OAuthNotConfiguredError extends Error {
  constructor() {
    super("OAuth provider secrets are not configured for this API environment.");
    this.name = "OAuthNotConfiguredError";
  }
}
