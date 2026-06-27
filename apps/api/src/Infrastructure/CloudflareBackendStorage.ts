import type {
  BackendJobRecord,
  BackendJobStatusRepository,
  BackendStateRepository,
  GeneratedAsset,
  GeneratedAssetInput,
  GeneratedAssetRepository,
  PluginSession,
  PluginSessionRepository,
  UsageEvent,
  UsageEventRepository
} from "../Domain/BackendState";

export interface CloudflareKvNamespace {
  readonly get: (key: string) => Promise<string | null>;
  readonly put: (
    key: string,
    value: string,
    options?: {
      readonly expirationTtl?: number;
    }
  ) => Promise<void>;
}

export interface CloudflareD1Database {
  readonly prepare: (sql: string) => CloudflareD1PreparedStatement;
}

export interface CloudflareD1PreparedStatement {
  readonly bind: (...values: readonly unknown[]) => {
    readonly run: () => Promise<unknown>;
    readonly first?: <T = unknown>() => Promise<T | null>;
  };
}

export interface CloudflareR2Bucket {
  readonly put: (
    key: string,
    value: string,
    options?: {
      readonly httpMetadata?: {
        readonly contentType?: string;
      };
    }
  ) => Promise<unknown>;
}

export class CloudflarePluginSessionRepository implements PluginSessionRepository {
  constructor(
    private readonly kv: CloudflareKvNamespace,
    private readonly options: {
      readonly sessionTtlSeconds: number;
    }
  ) {}

  async createSession(input: PluginSession): Promise<PluginSession> {
    await this.kv.put(`plugin-session:${input.sessionId}`, JSON.stringify(serializeSession(input)), {
      expirationTtl: this.options.sessionTtlSeconds
    });
    return input;
  }

  async getSession(sessionId: string): Promise<PluginSession | null> {
    const raw = await this.kv.get(`plugin-session:${sessionId}`);
    if (!raw) {
      return null;
    }

    return parseSession(raw);
  }
}

export class CloudflareUsageEventRepository implements UsageEventRepository {
  constructor(private readonly d1: CloudflareD1Database) {}

  async recordUsage(input: UsageEvent): Promise<UsageEvent> {
    await this.d1
      .prepare(
        `insert into usage_events (id, session_id, event_name, occurred_at)
         values (?, ?, ?, ?)`
      )
      .bind(input.id, input.sessionId, input.eventName, input.occurredAt.toISOString())
      .run();

    return input;
  }
}

export class CloudflareGeneratedAssetRepository implements GeneratedAssetRepository {
  constructor(private readonly r2: CloudflareR2Bucket) {}

  async putGeneratedAsset(input: GeneratedAssetInput): Promise<GeneratedAsset> {
    await this.r2.put(input.key, input.text, {
      httpMetadata: {
        contentType: input.contentType
      }
    });

    return {
      key: input.key,
      contentType: input.contentType
    };
  }
}

export class CloudflareBackendJobStatusRepository implements BackendJobStatusRepository {
  constructor(private readonly d1: CloudflareD1Database) {}

  async putBackendJob(input: BackendJobRecord): Promise<BackendJobRecord> {
    await this.d1
      .prepare(
        `insert into backend_jobs (id, kind, status, message, created_at, updated_at)
         values (?, ?, ?, ?, ?, ?)
         on conflict(id) do update set
           status = excluded.status,
           message = excluded.message,
           updated_at = excluded.updated_at`
      )
      .bind(
        input.jobId,
        input.kind,
        input.status,
        input.message ?? null,
        input.createdAt.toISOString(),
        input.updatedAt.toISOString()
      )
      .run();

    return input;
  }

  async getBackendJob(jobId: string): Promise<BackendJobRecord | null> {
    const statement = this.d1
      .prepare(
        `select id, kind, status, message, created_at, updated_at
         from backend_jobs
         where id = ?`
      )
      .bind(jobId);

    const row = await statement.first?.<BackendJobRow>();
    return row ? parseBackendJobRow(row) : null;
  }
}

export class CloudflareBackendStateRepository implements BackendStateRepository {
  private readonly sessions: CloudflarePluginSessionRepository;
  private readonly usage: CloudflareUsageEventRepository;
  private readonly assets: CloudflareGeneratedAssetRepository;
  private readonly jobs: CloudflareBackendJobStatusRepository;

  constructor(
    bindings: {
      readonly pluginSessionsKv: CloudflareKvNamespace;
      readonly usageD1: CloudflareD1Database;
      readonly generatedAssetsR2: CloudflareR2Bucket;
    },
    options: {
      readonly sessionTtlSeconds: number;
    }
  ) {
    this.sessions = new CloudflarePluginSessionRepository(bindings.pluginSessionsKv, options);
    this.usage = new CloudflareUsageEventRepository(bindings.usageD1);
    this.assets = new CloudflareGeneratedAssetRepository(bindings.generatedAssetsR2);
    this.jobs = new CloudflareBackendJobStatusRepository(bindings.usageD1);
  }

  createSession(input: PluginSession): Promise<PluginSession> {
    return this.sessions.createSession(input);
  }

  getSession(sessionId: string): Promise<PluginSession | null> {
    return this.sessions.getSession(sessionId);
  }

  recordUsage(input: UsageEvent): Promise<UsageEvent> {
    return this.usage.recordUsage(input);
  }

  putGeneratedAsset(input: GeneratedAssetInput): Promise<GeneratedAsset> {
    return this.assets.putGeneratedAsset(input);
  }

  putBackendJob(input: BackendJobRecord): Promise<BackendJobRecord> {
    return this.jobs.putBackendJob(input);
  }

  getBackendJob(jobId: string): Promise<BackendJobRecord | null> {
    return this.jobs.getBackendJob(jobId);
  }
}

interface BackendJobRow {
  readonly id?: unknown;
  readonly kind?: unknown;
  readonly status?: unknown;
  readonly message?: unknown;
  readonly created_at?: unknown;
  readonly updated_at?: unknown;
}

const serializeSession = (session: PluginSession) => ({
  sessionId: session.sessionId,
  figmaUserId: session.figmaUserId,
  figmaFileKey: session.figmaFileKey,
  licensePlan: session.licensePlan,
  expiresAt: session.expiresAt.toISOString()
});

const parseSession = (raw: string): PluginSession | null => {
  try {
    const value = JSON.parse(raw) as Partial<Record<keyof PluginSession, unknown>>;
    if (
      typeof value.sessionId !== "string" ||
      typeof value.figmaUserId !== "string" ||
      typeof value.figmaFileKey !== "string" ||
      (value.licensePlan !== "free" && value.licensePlan !== "team" && value.licensePlan !== "enterprise") ||
      typeof value.expiresAt !== "string"
    ) {
      return null;
    }

    const expiresAt = new Date(value.expiresAt);
    if (Number.isNaN(expiresAt.getTime())) {
      return null;
    }

    return {
      sessionId: value.sessionId,
      figmaUserId: value.figmaUserId,
      figmaFileKey: value.figmaFileKey,
      licensePlan: value.licensePlan,
      expiresAt
    };
  } catch {
    return null;
  }
};

const parseBackendJobRow = (row: BackendJobRow): BackendJobRecord | null => {
  if (
    typeof row.id !== "string" ||
    (row.kind !== "handoff-sync" && row.kind !== "provider-webhook") ||
    (row.status !== "queued" &&
      row.status !== "running" &&
      row.status !== "succeeded" &&
      row.status !== "failed") ||
    typeof row.created_at !== "string" ||
    typeof row.updated_at !== "string" ||
    (row.message !== null && row.message !== undefined && typeof row.message !== "string")
  ) {
    return null;
  }

  const createdAt = new Date(row.created_at);
  const updatedAt = new Date(row.updated_at);
  if (Number.isNaN(createdAt.getTime()) || Number.isNaN(updatedAt.getTime())) {
    return null;
  }

  return {
    jobId: row.id,
    kind: row.kind,
    status: row.status,
    createdAt,
    updatedAt,
    ...(typeof row.message === "string" ? { message: row.message } : {})
  };
};
