import { redactSensitiveText } from "@core/errors/AppError";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import {
  backendJobStatusResponseSchema,
  handoffSyncRequestSchema,
  pluginSessionRequestSchema,
  usageEventRequestSchema,
  type BackendJobStatusResponse,
  type HandoffSyncRequest,
  type PluginSessionResponse,
  type UsageEventResponse
} from "@figops/contracts";
import type { PluginBackendClient } from "./PluginBackendClient";

export const LOCAL_PREVIEW_BACKEND_STORAGE_KEY = "figops.localPreviewBackend.v1";

export interface LocalPreviewBackendClientOptions {
  readonly createId?: (kind: LocalPreviewBackendIdKind) => string;
  readonly maxAssets?: number;
  readonly maxJobs?: number;
  readonly maxSessions?: number;
  readonly maxUsageEvents?: number;
  readonly now?: () => Date;
  readonly storage: IStorageProvider;
  readonly storageKey?: string;
}

export type LocalPreviewBackendIdKind = "asset" | "job" | "session" | "usage";

interface LocalPreviewBackendState {
  readonly assets: readonly StoredGeneratedAsset[];
  readonly jobs: readonly StoredBackendJob[];
  readonly sessions: readonly StoredPluginSession[];
  readonly usageEvents: readonly StoredUsageEvent[];
  readonly version: 1;
}

interface StoredPluginSession extends PluginSessionResponse {}

interface StoredUsageEvent extends UsageEventResponse {}

interface StoredGeneratedAsset {
  readonly contentType: string;
  readonly createdAt: string;
  readonly fileName: string;
  readonly key: string;
  readonly operation: HandoffSyncRequest["operation"];
  readonly payloadSummary?: string;
  readonly sessionId: string;
  readonly targetProvider?: string;
  readonly text: string;
}

interface StoredBackendJob extends BackendJobStatusResponse {}

const defaultMaxAssets = 20;
const defaultMaxJobs = 50;
const defaultMaxSessions = 20;
const defaultMaxUsageEvents = 100;
// shortcut: only callers sharing this storage object are serialized, use transactional storage for multi-runtime writers.
const storageMutationQueues = new WeakMap<IStorageProvider, Map<string, Promise<void>>>();

export const createLocalPreviewBackendClient = (
  options: LocalPreviewBackendClientOptions
): PluginBackendClient => {
  const storageKey = options.storageKey ?? LOCAL_PREVIEW_BACKEND_STORAGE_KEY;
  const now = options.now ?? (() => new Date());
  const createId = options.createId ?? defaultId;

  return {
    createPluginSession: async (request) => {
      assertParsed(pluginSessionRequestSchema.parse(request));
      const timestamp = now();
      const session: StoredPluginSession = {
        expiresAt: new Date(timestamp.getTime() + 60 * 60 * 1_000).toISOString(),
        figmaFileKey: request.figmaFileKey,
        figmaUserId: request.figmaUserId,
        licensePlan: "free",
        sessionId: createId("session")
      };
      await updateState(options.storage, storageKey, options, (state) => ({
        ...state,
        sessions: keepNewest([...state.sessions, session], max(options.maxSessions, defaultMaxSessions))
      }));

      return session;
    },
    recordUsageEvent: async (request) => {
      assertParsed(usageEventRequestSchema.parse(request));
      await assertActiveSession(options.storage, storageKey, request.sessionId, now, options);
      const usageEvent: StoredUsageEvent = {
        eventName: request.eventName,
        id: createId("usage"),
        occurredAt: now().toISOString(),
        sessionId: request.sessionId
      };
      await updateState(options.storage, storageKey, options, (state) => ({
        ...state,
        usageEvents: keepNewest(
          [...state.usageEvents, usageEvent],
          max(options.maxUsageEvents, defaultMaxUsageEvents)
        )
      }));

      return usageEvent;
    },
    queueHandoffSync: async (request) => {
      assertParsed(handoffSyncRequestSchema.parse(request));
      await assertActiveSession(options.storage, storageKey, request.sessionId, now, options);

      const timestamp = now().toISOString();
      const usageEvent: StoredUsageEvent = {
        eventName: `handoff.${request.operation}`,
        id: createId("usage"),
        occurredAt: timestamp,
        sessionId: request.sessionId
      };
      const job: StoredBackendJob = {
        createdAt: timestamp,
        jobId: createId("job"),
        kind: "handoff-sync",
        message: "Local preview backend stored this handoff on this device only.",
        status: "succeeded",
        updatedAt: timestamp
      };
      const asset = request.generatedArtifact
        ? storedAssetFor(request, createId("asset"), timestamp)
        : null;

      await updateState(options.storage, storageKey, options, (state) => ({
        ...state,
        assets: asset
          ? keepNewest([...state.assets, asset], max(options.maxAssets, defaultMaxAssets))
          : state.assets,
        jobs: keepNewest([...state.jobs, job], max(options.maxJobs, defaultMaxJobs)),
        usageEvents: keepNewest(
          [...state.usageEvents, usageEvent],
          max(options.maxUsageEvents, defaultMaxUsageEvents)
        )
      }));

      return {
        ...(asset ? { assetKey: asset.key } : {}),
        jobId: job.jobId,
        status: "queued",
        usageEventId: usageEvent.id
      };
    },
    getBackendJobStatus: async (jobId) => {
      const state = await readState(options.storage, storageKey, options);
      const job = state.jobs.find((candidate) => candidate.jobId === jobId);
      if (!job) {
        throw new Error("Preview backend job was not found.");
      }

      assertParsed(backendJobStatusResponseSchema.parse(job));
      return job;
    }
  };
};

const storedAssetFor = (
  request: HandoffSyncRequest,
  assetId: string,
  createdAt: string
): StoredGeneratedAsset | null => {
  const artifact = request.generatedArtifact;
  if (!artifact) {
    return null;
  }

  return {
    contentType: artifact.contentType,
    createdAt,
    fileName: artifact.fileName,
    key: `preview-assets/${assetId}-${artifact.fileName}`,
    operation: request.operation,
    ...(request.payloadSummary
      ? { payloadSummary: redactSensitiveText(request.payloadSummary) }
      : {}),
    sessionId: request.sessionId,
    ...(request.targetProvider ? { targetProvider: request.targetProvider } : {}),
    text: redactSensitiveText(artifact.text)
  };
};

const assertActiveSession = async (
  storage: IStorageProvider,
  storageKey: string,
  sessionId: string,
  now: () => Date,
  options: LocalPreviewBackendClientOptions
): Promise<void> => {
  const state = await readState(storage, storageKey, options);
  const session = state.sessions.find((candidate) => candidate.sessionId === sessionId);
  if (!session || new Date(session.expiresAt).getTime() <= now().getTime()) {
    throw new Error("Plugin session is missing, expired, or invalid.");
  }
};

const updateState = async (
  storage: IStorageProvider,
  storageKey: string,
  options: LocalPreviewBackendClientOptions,
  update: (state: LocalPreviewBackendState) => LocalPreviewBackendState
): Promise<void> => {
  let queues = storageMutationQueues.get(storage);
  if (!queues) {
    queues = new Map();
    storageMutationQueues.set(storage, queues);
  }
  const previous = queues.get(storageKey) ?? Promise.resolve();
  const run = previous.then(async () => {
    await storage.set(storageKey, normalizeState(update(await readState(storage, storageKey, options)), options));
  });
  const queued = run.then(() => undefined, () => undefined);
  queues.set(storageKey, queued);
  try {
    await run;
  } finally {
    if (queues.get(storageKey) === queued) queues.delete(storageKey);
  }
};

const readState = async (
  storage: IStorageProvider,
  storageKey: string,
  options: LocalPreviewBackendClientOptions
): Promise<LocalPreviewBackendState> => normalizeState(await storage.get(storageKey), options);

const normalizeState = (
  value: unknown,
  options: LocalPreviewBackendClientOptions = { storage: noopStorage }
): LocalPreviewBackendState => {
  if (!isRecord(value) || value.version !== 1) {
    return emptyState();
  }

  return {
    assets: keepNewest(
      arrayOf(value.assets, isStoredGeneratedAsset),
      max(options.maxAssets, defaultMaxAssets)
    ),
    jobs: keepNewest(arrayOf(value.jobs, isStoredBackendJob), max(options.maxJobs, defaultMaxJobs)),
    sessions: keepNewest(
      arrayOf(value.sessions, isStoredPluginSession),
      max(options.maxSessions, defaultMaxSessions)
    ),
    usageEvents: keepNewest(
      arrayOf(value.usageEvents, isStoredUsageEvent),
      max(options.maxUsageEvents, defaultMaxUsageEvents)
    ),
    version: 1
  };
};

const emptyState = (): LocalPreviewBackendState => ({
  assets: [],
  jobs: [],
  sessions: [],
  usageEvents: [],
  version: 1
});

const isStoredPluginSession = (value: unknown): value is StoredPluginSession =>
  isRecord(value) &&
  typeof value.expiresAt === "string" &&
  typeof value.figmaFileKey === "string" &&
  typeof value.figmaUserId === "string" &&
  value.licensePlan === "free" &&
  typeof value.sessionId === "string";

const isStoredUsageEvent = (value: unknown): value is StoredUsageEvent =>
  isRecord(value) &&
  typeof value.eventName === "string" &&
  typeof value.id === "string" &&
  typeof value.occurredAt === "string" &&
  typeof value.sessionId === "string";

const isStoredGeneratedAsset = (value: unknown): value is StoredGeneratedAsset =>
  isRecord(value) &&
  typeof value.contentType === "string" &&
  typeof value.createdAt === "string" &&
  typeof value.fileName === "string" &&
  typeof value.key === "string" &&
  (value.operation === "generate" || value.operation === "sync") &&
  typeof value.sessionId === "string" &&
  typeof value.text === "string";

const isStoredBackendJob = (value: unknown): value is StoredBackendJob =>
  backendJobStatusResponseSchema.parse(value).ok;

const arrayOf = <TValue>(
  value: unknown,
  predicate: (candidate: unknown) => candidate is TValue
): readonly TValue[] => (Array.isArray(value) ? value.filter(predicate) : []);

const keepNewest = <TValue>(values: readonly TValue[], limit: number): readonly TValue[] =>
  values.slice(-limit);

const max = (value: number | undefined, fallback: number): number =>
  Number.isFinite(value) && value !== undefined && value > 0 ? Math.floor(value) : fallback;

const assertParsed = (result: { readonly ok: boolean; readonly issues?: readonly unknown[] }) => {
  if (!result.ok) {
    throw new Error("Preview backend request failed contract validation.");
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const defaultId = (kind: LocalPreviewBackendIdKind): string =>
  `${kind}_${crypto.randomUUID().replaceAll("-", "")}`;

const noopStorage: IStorageProvider = {
  delete: async () => undefined,
  get: async () => null,
  set: async () => undefined
};
