import {
  createOutboxEntry,
  discardOutboxEntry,
  failOutboxEntry,
  isOutboxEntryTerminal,
  retryOutboxEntry,
  succeedOutboxEntry,
  type OutboxEntry,
  type OutboxPayload,
  type OutboxRepository
} from "../Domain/OutboxEntry";
import { canTransitionOutboxEntry } from "../Domain/OutboxStateMachine";
import { redactSensitiveText } from "@core/errors/AppError";
import type { Event } from "@core/messaging/contracts";
import { createTraceId } from "@core/ids/TraceIds";
import type { TrackerProviderKind } from "@core/platform/TrackerProviderKind";
import { isRecord } from "@core/validation/guards";
import { match } from "ts-pattern";
import type { Simplify } from "type-fest";
import type {
  TaskProviderRegistry
} from "../Domain/TaskPorts";
import type { TrackerConnectionResolver } from "../Domain/TrackerConnection";
import {
  TaskCommentAddedEvent,
  TaskDesignSpecPushedEvent,
  TaskHandoffStatusPushedEvent,
  TaskMessageTypes
} from "../PublicAPI/messages";

type Clock = () => string;
type IdFactory = () => string;
type EventPublisher = (event: Event) => void | Promise<void>;

const noopEventPublisher: EventPublisher = async () => undefined;

type QueuedTaskWriteOperation =
  | typeof TaskMessageTypes.addComment
  | typeof TaskMessageTypes.pushDesignSpec
  | typeof TaskMessageTypes.pushHandoffStatus;

export interface QueueFailedTaskWriteRequest {
  readonly operation: QueuedTaskWriteOperation;
  readonly provider: TrackerProviderKind;
  readonly itemId: string;
  readonly payload: OutboxPayload;
  readonly error: unknown;
}

type QueuedWriteReadModelShape = {
  readonly id: string;
  readonly operationLabel: string;
  readonly status: OutboxEntry["status"];
  readonly statusLabel: string;
  readonly attemptLabel: string;
  readonly canRetry: boolean;
  readonly canDiscard: boolean;
  readonly lastError?: string;
  readonly nextAttemptAt?: string;
  readonly redactedFieldLabels: readonly string[];
  readonly safeDiagnostic: string;
};

export type QueuedWriteReadModel = Simplify<QueuedWriteReadModelShape>;

export interface TaskOutboxReadModel {
  readonly entries: readonly QueuedWriteReadModel[];
  readonly hasQueuedWrites: boolean;
  readonly openPluginToSyncMessage: string;
}

export interface EnqueueOutboxEntryCommand {
  readonly id: string;
  readonly operation: string;
  readonly payload: OutboxPayload;
  readonly idempotencyKey: string;
  readonly correlationId: string;
  readonly maxAttempts?: number;
}

export interface RetryOutboxEntryCommand {
  readonly entryId: string;
}

export interface DiscardOutboxEntryCommand {
  readonly entryId: string;
  readonly reason: string;
}

export class EnqueueOutboxEntryHandler {
  constructor(
    private readonly repository: OutboxRepository,
    private readonly now: Clock = () => new Date().toISOString()
  ) {}

  async handle(command: EnqueueOutboxEntryCommand): Promise<OutboxEntry> {
    return runExclusiveOutboxMutation(this.repository, `idempotency:${command.idempotencyKey}`, async () => {
      const existing = await this.repository.findByIdempotencyKey(command.idempotencyKey);
      if (existing) {
        return existing;
      }

      const entry = createOutboxEntry({
        ...command,
        createdAt: this.now()
      });
      await this.repository.save(entry);
      return entry;
    });
  }
}

export class RetryOutboxEntryHandler {
  constructor(
    private readonly repository: OutboxRepository,
    private readonly now: Clock = () => new Date().toISOString()
  ) {}

  async handle(command: RetryOutboxEntryCommand): Promise<OutboxEntry> {
    return runExclusiveOutboxMutation(this.repository, command.entryId, async () => {
      const entry = await this.loadEntry(command.entryId);
      if (isOutboxEntryTerminal(entry)) {
        return entry;
      }

      const retrying = retryOutboxEntry(entry, { retriedAt: this.now() });
      await this.repository.save(retrying);
      return retrying;
    });
  }

  private async loadEntry(entryId: string): Promise<OutboxEntry> {
    const entry = await this.repository.get(entryId);
    if (!entry) {
      throw new Error(`Outbox entry ${entryId} is missing.`);
    }

    return entry;
  }
}

export class DiscardOutboxEntryHandler {
  constructor(
    private readonly repository: OutboxRepository,
    private readonly now: Clock = () => new Date().toISOString()
  ) {}

  async handle(command: DiscardOutboxEntryCommand): Promise<OutboxEntry> {
    return runExclusiveOutboxMutation(this.repository, command.entryId, async () => {
      const entry = await this.loadEntry(command.entryId);
      if (isOutboxEntryTerminal(entry)) {
        return entry;
      }

      const discarded = discardOutboxEntry(entry, {
        discardedAt: this.now(),
        reason: command.reason
      });
      await this.repository.save(discarded);
      return discarded;
    });
  }

  private async loadEntry(entryId: string): Promise<OutboxEntry> {
    const entry = await this.repository.get(entryId);
    if (!entry) {
      throw new Error(`Outbox entry ${entryId} is missing.`);
    }

    return entry;
  }
}

export class TaskWriteOutbox {
  constructor(
    private readonly repository: OutboxRepository,
    private readonly now: Clock = () => new Date().toISOString(),
    private readonly idFactory: IdFactory = createOutboxId,
    private readonly correlationIdFactory: IdFactory = createCorrelationId
  ) {}

  async enqueueFailedWrite(request: QueueFailedTaskWriteRequest): Promise<OutboxEntry> {
    const payload = {
      provider: request.provider,
      itemId: request.itemId,
      ...request.payload
    };
    const idempotencyKey = createIdempotencyKey(request.operation, request.provider, payload);
    return runExclusiveOutboxMutation(this.repository, `idempotency:${idempotencyKey}`, async () => {
      const existing = await this.repository.findByIdempotencyKey(idempotencyKey);
      if (existing) {
        return existing;
      }

      const timestamp = this.now();
      const pending = createOutboxEntry({
        id: this.idFactory(),
        operation: request.operation,
        payload,
        idempotencyKey,
        correlationId: this.correlationIdFactory(),
        createdAt: timestamp,
        maxAttempts: 3
      });
      const failed = failOutboxEntry(pending, {
        failedAt: timestamp,
        error: sanitizeOutboxError(request.error)
      });
      await this.repository.save(failed);
      return failed;
    });
  }
}

export class GetOutboxReadModelHandler {
  constructor(private readonly repository: OutboxRepository) {}

  async handle(): Promise<TaskOutboxReadModel> {
    return buildTaskOutboxReadModel(await this.repository.listUnresolved());
  }
}

export class ReplayOutboxEntryHandler {
  constructor(
    private readonly repository: OutboxRepository,
    private readonly connections: TrackerConnectionResolver,
    private readonly providers: TaskProviderRegistry,
    private readonly publishEvent: EventPublisher = noopEventPublisher,
    private readonly now: Clock = () => new Date().toISOString()
  ) {}

  async handle(command: RetryOutboxEntryCommand): Promise<OutboxEntry> {
    return runExclusiveOutboxMutation(this.repository, command.entryId, async () => {
      const entry = await this.loadEntry(command.entryId);
      if (isOutboxEntryTerminal(entry)) {
        return entry;
      }

      const retrying = retryOutboxEntry(entry, { retriedAt: this.now() });
      await this.repository.save(retrying);

      try {
        const replayed = await this.replay(retrying);
        const completed = replayed
          ? succeedOutboxEntry(retrying, { succeededAt: this.now() })
          : failOutboxEntry(retrying, {
              failedAt: this.now(),
              error: "Provider returned false."
            });
        await this.repository.save(completed);
        if (completed.status === "succeeded") {
          await this.publishSuccessEvent(completed);
        }
        return completed;
      } catch (error) {
        const failed = failOutboxEntry(retrying, {
          failedAt: this.now(),
          error: sanitizeOutboxError(error)
        });
        await this.repository.save(failed);
        return failed;
      }
    });
  }

  private async replay(entry: OutboxEntry): Promise<boolean> {
    const payload = entry.payload;
    const provider = readProvider(payload);
    const itemId = readString(payload, "itemId");
    const connection = await this.connections.resolve(provider);

    return match(entry.operation)
      .with(TaskMessageTypes.addComment, () =>
        this.providers.commentWriterFor(connection.provider).addComment({
          itemId,
          markdownMessage: readString(payload, "markdownMessage"),
          connection
        })
      )
      .with(TaskMessageTypes.pushHandoffStatus, () =>
        this.providers.handoffStatusWriterFor(connection.provider).pushHandoffStatus({
          itemId,
          status: readString(payload, "status"),
          connection
        })
      )
      .with(TaskMessageTypes.pushDesignSpec, () =>
        this.providers.designSpecWriterFor(connection.provider).pushDesignSpec({
          itemId,
          markdownSpec: readString(payload, "markdownSpec"),
          designTokens: readStringRecord(payload, "designTokens"),
          connection
        })
      )
      .otherwise((operation) => {
        throw new Error(`Unsupported outbox operation ${operation}.`);
      });
  }

  private async publishSuccessEvent(entry: OutboxEntry): Promise<void> {
    const provider = readProvider(entry.payload);
    const itemId = readString(entry.payload, "itemId");

    await match(entry.operation)
      .with(TaskMessageTypes.addComment, () =>
        this.publishEvent(new TaskCommentAddedEvent(itemId, provider))
      )
      .with(TaskMessageTypes.pushHandoffStatus, () =>
        this.publishEvent(
          new TaskHandoffStatusPushedEvent(itemId, provider, readString(entry.payload, "status"))
        )
      )
      .with(TaskMessageTypes.pushDesignSpec, () =>
        this.publishEvent(new TaskDesignSpecPushedEvent(itemId, provider))
      )
      .otherwise(async () => undefined);
  }

  private async loadEntry(entryId: string): Promise<OutboxEntry> {
    const entry = await this.repository.get(entryId);
    if (!entry) {
      throw new Error(`Outbox entry ${entryId} is missing.`);
    }

    return entry;
  }
}

export const buildTaskOutboxReadModel = (
  entries: readonly OutboxEntry[]
): TaskOutboxReadModel => ({
  entries: entries.map(toQueuedWriteReadModel),
  hasQueuedWrites: entries.length > 0,
  openPluginToSyncMessage:
    "Open this Figma file and run the plugin to retry pending sync items."
});

export const toQueuedWriteReadModel = (entry: OutboxEntry): QueuedWriteReadModel => {
  const lastError = entry.lastError ? sanitizeOutboxError(entry.lastError) : undefined;

  return {
    id: entry.id,
    operationLabel: operationLabelFor(entry),
    status: entry.status,
    statusLabel: entry.status,
    attemptLabel: `${entry.attemptCount} of ${entry.maxAttempts} attempts`,
    canRetry: canTransitionOutboxEntry(entry, "retry"),
    canDiscard: canTransitionOutboxEntry(entry, "discard"),
    lastError,
    nextAttemptAt: entry.nextAttemptAt,
    redactedFieldLabels: entry.payloadSummary.redactedFieldPaths,
    safeDiagnostic: createSafeDiagnostic(entry, lastError)
  };
};

const createSafeDiagnostic = (entry: OutboxEntry, lastError: string | undefined): string =>
  JSON.stringify({
    id: entry.id,
    operation: entry.operation,
    status: entry.status,
    attemptCount: entry.attemptCount,
    maxAttempts: entry.maxAttempts,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    nextAttemptAt: entry.nextAttemptAt,
    lastError,
    payloadSummary: {
      format: entry.payloadSummary.format,
      fieldPaths: entry.payloadSummary.fieldPaths,
      redactedFieldPaths: entry.payloadSummary.redactedFieldPaths,
      sizeBytes: entry.payloadSummary.sizeBytes
    },
    idempotencyKeyHash: checksum(entry.idempotencyKey),
    correlationId: entry.correlationId
  });

const operationLabelFor = (entry: OutboxEntry): string => {
  const itemId = isRecord(entry.payload) && typeof entry.payload.itemId === "string"
    ? entry.payload.itemId
    : "tracked item";

  return match(entry.operation)
    .with(TaskMessageTypes.addComment, () => `Comment on ${itemId}`)
    .with(TaskMessageTypes.pushDesignSpec, () => `Design spec for ${itemId}`)
    .with(TaskMessageTypes.pushHandoffStatus, () => `Handoff status for ${itemId}`)
    .otherwise((operation) => operation);
};

const createOutboxId = (): string => createTraceId("outbox");

const createCorrelationId = (): string => createTraceId("correlation");

const createIdempotencyKey = (
  operation: string,
  provider: TrackerProviderKind,
  payload: OutboxPayload
): string => `${provider}:${operation}:${checksum(JSON.stringify(stableSort(payload)))}`;

const checksum = (value: string): string => {
  let hash = 0;
  for (const character of value) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }

  return hash.toString(36);
};

const stableSort = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(stableSort);
  }

  if (!isRecord(value)) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, stableSort(child)])
  );
};

const sanitizeOutboxError = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  return redactSensitiveText(message)
    .replace(/(token|authorization|password|pat|secret)=\S+/gi, "$1=[redacted]")
    .replace(/\s+/g, " ")
    .slice(0, 240);
};

const readProvider = (payload: OutboxPayload): TrackerProviderKind => {
  const provider = readString(payload, "provider");
  return provider as TrackerProviderKind;
};

const readString = (payload: OutboxPayload, field: string): string => {
  const value = payload[field];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`Outbox payload field ${field} is required.`);
  }

  return value;
};

const readStringRecord = (payload: OutboxPayload, field: string): Record<string, string> => {
  const value = payload[field];
  if (!isRecord(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string")
  );
};

const outboxMutationQueues = new WeakMap<OutboxRepository, Map<string, Promise<void>>>();

const runExclusiveOutboxMutation = async <TValue>(
  repository: OutboxRepository,
  key: string,
  operation: () => Promise<TValue>
): Promise<TValue> => {
  const queues = outboxMutationQueues.get(repository) ?? new Map<string, Promise<void>>();
  outboxMutationQueues.set(repository, queues);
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
