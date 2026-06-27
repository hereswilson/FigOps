import type {
  BackendJobRecord,
  BackendStateRepository,
  GeneratedAsset,
  GeneratedAssetInput,
  PluginSession,
  UsageEvent
} from "../Domain/BackendState";

export class InMemoryBackendStateRepository implements BackendStateRepository {
  readonly sessions: PluginSession[] = [];
  readonly usageEvents: UsageEvent[] = [];
  readonly assets: GeneratedAssetInput[] = [];
  readonly backendJobs: BackendJobRecord[] = [];
  private readonly sessionsById = new Map<string, PluginSession>();
  private readonly jobsById = new Map<string, BackendJobRecord>();

  async createSession(input: PluginSession): Promise<PluginSession> {
    this.sessions.push(input);
    if (!this.sessionsById.has(input.sessionId)) {
      this.sessionsById.set(input.sessionId, input);
    }
    return input;
  }

  async getSession(sessionId: string): Promise<PluginSession | null> {
    return (
      this.sessionsById.get(sessionId) ??
      this.sessions.find((session) => session.sessionId === sessionId) ??
      null
    );
  }

  async recordUsage(input: UsageEvent): Promise<UsageEvent> {
    this.usageEvents.push(input);
    return input;
  }

  async putGeneratedAsset(input: GeneratedAssetInput): Promise<GeneratedAsset> {
    this.assets.push(input);
    return {
      key: input.key,
      contentType: input.contentType
    };
  }

  async putBackendJob(input: BackendJobRecord): Promise<BackendJobRecord> {
    this.backendJobs.push(input);
    this.jobsById.set(input.jobId, input);
    return input;
  }

  async getBackendJob(jobId: string): Promise<BackendJobRecord | null> {
    return (
      this.jobsById.get(jobId) ??
      this.backendJobs.find((job) => job.jobId === jobId) ??
      null
    );
  }
}
