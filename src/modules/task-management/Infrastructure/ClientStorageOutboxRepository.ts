import type { IStorageProvider } from "@core/storage/IStorageProvider";
import {
  isNonEmptyString,
  isRecord,
  isStringArray
} from "@core/validation/guards";
import {
  isOutboxEntryReady,
  isOutboxEntryUnresolved,
  type OutboxEntry,
  type OutboxEntryStatus,
  type OutboxPayloadSummary,
  type OutboxRepository
} from "../Domain/OutboxEntry";

export const TASK_OUTBOX_STORAGE_KEY = "figops.task-management.outbox.v1";

interface StoredOutboxCollection {
  readonly version: 1;
  readonly entries: readonly unknown[];
}

const OUTBOX_STATUSES: readonly OutboxEntryStatus[] = [
  "pending",
  "retrying",
  "succeeded",
  "failed",
  "discarded"
];

export class ClientStorageOutboxRepository implements OutboxRepository {
  constructor(
    private readonly storage: IStorageProvider,
    private readonly storageKey = TASK_OUTBOX_STORAGE_KEY
  ) {}

  async save(entry: OutboxEntry): Promise<void> {
    await runExclusiveStorageMutation(this.storage, this.storageKey, async () => {
      const entries = await this.loadEntries();
      const nextEntries = [
        ...entries.filter((candidate) => candidate.id !== entry.id),
        entry
      ].sort(compareOutboxEntries);

      await this.storage.set(this.storageKey, {
        version: 1,
        entries: nextEntries
      });
    });
  }

  async get(id: string): Promise<OutboxEntry | null> {
    return (await this.loadEntries()).find((entry) => entry.id === id) ?? null;
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<OutboxEntry | null> {
    return (
      (await this.loadEntries()).find((entry) => entry.idempotencyKey === idempotencyKey) ?? null
    );
  }

  async listReady(readyAt: string): Promise<readonly OutboxEntry[]> {
    return (await this.loadEntries())
      .filter((entry) => isOutboxEntryReady(entry, readyAt))
      .sort(compareOutboxEntries);
  }

  async listUnresolved(): Promise<readonly OutboxEntry[]> {
    return (await this.loadEntries())
      .filter(isOutboxEntryUnresolved)
      .sort(compareOutboxEntries);
  }

  private async loadEntries(): Promise<OutboxEntry[]> {
    const stored = await this.storage.get<unknown>(this.storageKey);
    if (!stored) {
      return [];
    }

    if (!isStoredOutboxCollection(stored)) {
      await this.discardUnreadableOutbox();
      return [];
    }

    return stored.entries.filter(isOutboxEntry);
  }

  private async discardUnreadableOutbox(): Promise<void> {
    try {
      await this.storage.delete(this.storageKey);
    } catch {
      // A broken clientStorage delete should not turn an already unusable outbox into a read failure.
    }
  }
}

const compareOutboxEntries = (left: OutboxEntry, right: OutboxEntry): number =>
  left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id);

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

const isStoredOutboxCollection = (value: unknown): value is StoredOutboxCollection => {
  if (!isRecord(value)) {
    return false;
  }

  return value.version === 1 && Array.isArray(value.entries);
};

const isOutboxEntry = (value: unknown): value is OutboxEntry => {
  if (!isRecord(value)) {
    return false;
  }

  const candidate = value as Partial<OutboxEntry>;
  return (
    isNonEmptyString(candidate.id) &&
    isNonEmptyString(candidate.operation) &&
    isRecord(candidate.payload) &&
    isOutboxPayloadSummary(candidate.payloadSummary) &&
    isNonEmptyString(candidate.idempotencyKey) &&
    isNonEmptyString(candidate.correlationId) &&
    isOutboxEntryStatus(candidate.status) &&
    isNonNegativeInteger(candidate.attemptCount) &&
    isPositiveInteger(candidate.maxAttempts) &&
    candidate.attemptCount <= candidate.maxAttempts &&
    isNonEmptyString(candidate.createdAt) &&
    isNonEmptyString(candidate.updatedAt) &&
    isOptionalString(candidate.nextAttemptAt) &&
    isOptionalString(candidate.lastError) &&
    isOptionalString(candidate.succeededAt) &&
    isOptionalString(candidate.discardedAt) &&
    isOptionalString(candidate.discardReason)
  );
};

const isOutboxPayloadSummary = (value: unknown): value is OutboxPayloadSummary => {
  if (!isRecord(value)) {
    return false;
  }

  const candidate = value as Partial<OutboxPayloadSummary>;
  return (
    candidate.format === "redacted-json" &&
    isStringArray(candidate.fieldPaths) &&
    isStringArray(candidate.redactedFieldPaths) &&
    Number.isFinite(candidate.sizeBytes) &&
    Number(candidate.sizeBytes) >= 0
  );
};

const isOutboxEntryStatus = (value: unknown): value is OutboxEntryStatus =>
  typeof value === "string" && OUTBOX_STATUSES.includes(value as OutboxEntryStatus);

const isOptionalString = (value: unknown): value is string | undefined =>
  value === undefined || typeof value === "string";

const isNonNegativeInteger = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0;

const isPositiveInteger = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) > 0;
