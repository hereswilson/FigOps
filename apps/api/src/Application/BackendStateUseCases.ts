import type {
  BackendJobKind,
  BackendJobStatusResponse,
  HandoffSyncRequest,
  HandoffSyncResponse,
  PluginSessionRequest,
  PluginSessionResponse,
  ProviderWebhookEventRequest,
  ProviderWebhookEventResponse,
  UsageEventRequest,
  UsageEventResponse
} from "@figops/contracts";
import {
  BackendStateStorageNotConfiguredError,
  type BackendJobRecord,
  type BackendJobStatusRepository,
  type BackendWorkQueue,
  InvalidPluginSessionError,
  type GeneratedAssetRepository,
  type PluginSessionRepository,
  type UsageEventRepository
} from "../Domain/BackendState";

export interface BackendStateUseCaseDependencies {
  readonly pluginSessions: PluginSessionRepository;
  readonly usageEvents: UsageEventRepository;
  readonly generatedAssets: GeneratedAssetRepository;
  readonly createSessionId: () => string;
  readonly createUsageEventId: () => string;
  readonly createAssetKey: (request: HandoffSyncRequest) => string;
  readonly createJobId?: () => string;
  readonly now: () => Date;
  readonly backendJobs?: BackendJobStatusRepository;
  readonly workQueue?: BackendWorkQueue;
}

export class CreatePluginSessionUseCase {
  constructor(private readonly dependencies: BackendStateUseCaseDependencies) {}

  async execute(request: PluginSessionRequest): Promise<PluginSessionResponse> {
    const expiresAt = new Date(this.dependencies.now().getTime() + 60 * 60 * 1_000);
    const session = await this.dependencies.pluginSessions.createSession({
      sessionId: this.dependencies.createSessionId(),
      figmaUserId: request.figmaUserId,
      figmaFileKey: request.figmaFileKey,
      licensePlan: "free",
      expiresAt
    });

    return {
      sessionId: session.sessionId,
      figmaUserId: session.figmaUserId,
      figmaFileKey: session.figmaFileKey,
      licensePlan: session.licensePlan,
      expiresAt: session.expiresAt.toISOString()
    };
  }
}

export class RecordUsageEventUseCase {
  constructor(private readonly dependencies: BackendStateUseCaseDependencies) {}

  async execute(request: UsageEventRequest): Promise<UsageEventResponse> {
    await assertActiveSession(this.dependencies.pluginSessions, request.sessionId, this.dependencies.now);

    const usageEvent = await this.dependencies.usageEvents.recordUsage({
      id: this.dependencies.createUsageEventId(),
      sessionId: request.sessionId,
      eventName: request.eventName,
      occurredAt: this.dependencies.now()
    });

    return {
      id: usageEvent.id,
      sessionId: usageEvent.sessionId,
      eventName: usageEvent.eventName,
      occurredAt: usageEvent.occurredAt.toISOString()
    };
  }
}

export class QueueHandoffSyncUseCase {
  constructor(private readonly dependencies: BackendStateUseCaseDependencies) {}

  async execute(request: HandoffSyncRequest): Promise<HandoffSyncResponse> {
    await assertActiveSession(this.dependencies.pluginSessions, request.sessionId, this.dependencies.now);

    const usageEvent = await this.dependencies.usageEvents.recordUsage({
      id: this.dependencies.createUsageEventId(),
      sessionId: request.sessionId,
      eventName: `handoff.${request.operation}`,
      occurredAt: this.dependencies.now()
    });

    const queuedJob = await this.queueBackendJob("handoff-sync", request);

    if (!request.generatedArtifact) {
      return handoffSyncResponse(usageEvent.id, undefined, queuedJob);
    }

    const asset = await this.dependencies.generatedAssets.putGeneratedAsset({
      key: this.dependencies.createAssetKey(request),
      text: request.generatedArtifact.text,
      contentType: request.generatedArtifact.contentType
    });

    return handoffSyncResponse(usageEvent.id, asset.key, queuedJob);
  }

  private queueBackendJob(
    kind: BackendJobKind,
    payload: unknown
  ): Promise<BackendJobRecord | undefined> {
    return queueBackendJob(this.dependencies, kind, payload);
  }
}

export class IngestProviderWebhookEventUseCase {
  constructor(private readonly dependencies: BackendStateUseCaseDependencies) {}

  async execute(request: ProviderWebhookEventRequest): Promise<ProviderWebhookEventResponse> {
    const queuedJob = await queueBackendJob(this.dependencies, "provider-webhook", request);
    if (!queuedJob) {
      throw new BackendStateStorageNotConfiguredError();
    }

    return {
      status: "queued",
      jobId: queuedJob.jobId
    };
  }
}

export class GetBackendJobStatusUseCase {
  constructor(private readonly repository: BackendJobStatusRepository) {}

  async execute(jobId: string): Promise<BackendJobStatusResponse | null> {
    const job = await this.repository.getBackendJob(jobId);
    return job ? backendJobStatusResponse(job) : null;
  }
}

const assertActiveSession = async (
  repository: PluginSessionRepository,
  sessionId: string,
  now: () => Date
): Promise<void> => {
  const session = await repository.getSession(sessionId);
  if (!session) {
    throw new InvalidPluginSessionError();
  }

  if (session.expiresAt.getTime() <= now().getTime()) {
    throw new InvalidPluginSessionError("Plugin session has expired.");
  }
};

const queueBackendJob = async (
  dependencies: BackendStateUseCaseDependencies,
  kind: BackendJobKind,
  payload: unknown
): Promise<BackendJobRecord | undefined> => {
  if (!dependencies.backendJobs || !dependencies.workQueue) {
    return undefined;
  }

  const now = dependencies.now();
  const job: BackendJobRecord = {
    jobId: dependencies.createJobId?.() ?? defaultJobId(),
    kind,
    status: "queued",
    createdAt: now,
    updatedAt: now
  };

  await dependencies.backendJobs.putBackendJob(job);
  await dependencies.workQueue.enqueue({
    jobId: job.jobId,
    kind,
    payload
  });

  return job;
};

const handoffSyncResponse = (
  usageEventId: string,
  assetKey: string | undefined,
  queuedJob: BackendJobRecord | undefined
): HandoffSyncResponse => ({
  status: "queued",
  usageEventId,
  ...(assetKey ? { assetKey } : {}),
  ...(queuedJob ? { jobId: queuedJob.jobId } : {})
});

const backendJobStatusResponse = (job: BackendJobRecord): BackendJobStatusResponse => ({
  jobId: job.jobId,
  kind: job.kind,
  status: job.status,
  createdAt: job.createdAt.toISOString(),
  updatedAt: job.updatedAt.toISOString(),
  ...(job.message ? { message: job.message } : {})
});

const defaultJobId = (): string => `job_${crypto.randomUUID().replaceAll("-", "")}`;
