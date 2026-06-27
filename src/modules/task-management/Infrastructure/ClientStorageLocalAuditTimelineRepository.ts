import type { IStorageProvider } from "@core/storage/IStorageProvider";
import {
  type LocalAuditEvent,
  type LocalAuditEventDraft,
  type LocalAuditTimelineListRequest,
  type LocalAuditTimelineRepository,
  type LocalAuditTimelineRepositoryOptions,
  createLocalAuditEvent,
  normalizeAuditIdentifier,
  normalizeOptionalAuditIdentifier
} from "../Domain/LocalAuditTimeline";

interface StoredLocalAuditTimeline {
  readonly version: 1;
  readonly events: readonly LocalAuditEvent[];
}

const storageKey = "figops.task-management.local-audit.v1";
const defaultMaxEventsPerFile = 200;

export class ClientStorageLocalAuditTimelineRepository implements LocalAuditTimelineRepository {
  private readonly maxEventsPerFile: number;

  constructor(
    private readonly storage: IStorageProvider,
    options: LocalAuditTimelineRepositoryOptions = {}
  ) {
    this.maxEventsPerFile = positiveLimit(
      options.maxEventsPerFile ?? defaultMaxEventsPerFile,
      defaultMaxEventsPerFile
    );
  }

  async append(draft: LocalAuditEventDraft): Promise<LocalAuditEvent> {
    const event = createLocalAuditEvent(draft);
    await runExclusiveStorageMutation(this.storage, storageKey, async () => {
      const events = await this.readEvents();
      const scopedEvents = [...events.filter((stored) => stored.fileKey === event.fileKey), event]
        .slice(-this.maxEventsPerFile);
      const nextEvents = [
        ...events.filter((stored) => stored.fileKey !== event.fileKey),
        ...scopedEvents
      ];

      await this.storage.set<StoredLocalAuditTimeline>(storageKey, {
        version: 1,
        events: nextEvents
      });
    });

    return event;
  }

  async list(request: LocalAuditTimelineListRequest): Promise<readonly LocalAuditEvent[]> {
    const fileKey = normalizeAuditIdentifier("File key", request.fileKey);
    const itemId = normalizeOptionalAuditIdentifier("Tracked item ID", request.itemId);
    const nodeId = normalizeOptionalAuditIdentifier("Figma node ID", request.nodeId);
    const correlationId = normalizeOptionalAuditIdentifier(
      "Correlation ID",
      request.correlationId
    );

    return (await this.readEvents()).filter(
      (event) =>
        event.fileKey === fileKey &&
        (request.kind === undefined || event.kind === request.kind) &&
        (itemId === undefined || event.itemId === itemId) &&
        (nodeId === undefined || event.nodeId === nodeId) &&
        (correlationId === undefined || event.correlationId === correlationId)
    );
  }

  private async readEvents(): Promise<readonly LocalAuditEvent[]> {
    const stored = await this.storage.get<StoredLocalAuditTimeline>(storageKey);
    if (!stored || !Array.isArray(stored.events)) {
      return [];
    }

    return stored.events.flatMap((event) => {
      try {
        return [createLocalAuditEvent(event as LocalAuditEventDraft)];
      } catch {
        return [];
      }
    });
  }
}

const positiveLimit = (value: number, fallback: number): number =>
  Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;

const storageMutationQueues = new WeakMap<IStorageProvider, Map<string, Promise<void>>>();

const runExclusiveStorageMutation = async <TValue>(
  storage: IStorageProvider,
  key: string,
  operation: () => Promise<TValue>
): Promise<TValue> => {
  const queues = getStorageMutationQueues(storage);
  const previous = queues.get(key) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(operation);
  const queued = run.then(() => undefined, () => undefined);
  queues.set(key, queued);

  try {
    return await run;
  } finally {
    if (queues.get(key) === queued) {
      queues.delete(key);
    }
  }
};

const getStorageMutationQueues = (storage: IStorageProvider): Map<string, Promise<void>> => {
  const existing = storageMutationQueues.get(storage);
  if (existing) {
    return existing;
  }

  const queues = new Map<string, Promise<void>>();
  storageMutationQueues.set(storage, queues);
  return queues;
};
