import {
  canTransitionOutboxEntry,
  isOutboxStatusReadyForReplay,
  isOutboxStatusTerminal,
  isOutboxStatusUnresolved,
  transitionOutboxEntryStatus,
  type OutboxEntryStatus
} from "./OutboxStateMachine";

export type { OutboxEntryStatus } from "./OutboxStateMachine";

export type OutboxPayload = Record<string, unknown>;

export interface OutboxPayloadSummary {
  readonly format: "redacted-json";
  readonly fieldPaths: readonly string[];
  readonly redactedFieldPaths: readonly string[];
  readonly sizeBytes: number;
}

export interface OutboxEntry {
  readonly id: string;
  readonly operation: string;
  readonly payload: OutboxPayload;
  readonly payloadSummary: OutboxPayloadSummary;
  readonly idempotencyKey: string;
  readonly correlationId: string;
  readonly status: OutboxEntryStatus;
  readonly attemptCount: number;
  readonly maxAttempts: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly nextAttemptAt?: string;
  readonly lastError?: string;
  readonly succeededAt?: string;
  readonly discardedAt?: string;
  readonly discardReason?: string;
}

export interface OutboxRepository {
  save(entry: OutboxEntry): Promise<void>;
  get(id: string): Promise<OutboxEntry | null>;
  findByIdempotencyKey(idempotencyKey: string): Promise<OutboxEntry | null>;
  listReady(readyAt: string): Promise<readonly OutboxEntry[]>;
  listUnresolved(): Promise<readonly OutboxEntry[]>;
}

export interface CreateOutboxEntryRequest {
  readonly id: string;
  readonly operation: string;
  readonly payload: OutboxPayload;
  readonly idempotencyKey: string;
  readonly correlationId: string;
  readonly createdAt: string;
  readonly maxAttempts?: number;
}

export interface RetryOutboxEntryRequest {
  readonly retriedAt: string;
}

export interface SucceedOutboxEntryRequest {
  readonly succeededAt: string;
}

export interface FailOutboxEntryRequest {
  readonly failedAt: string;
  readonly error: string;
  readonly nextAttemptAt?: string;
}

export interface DiscardOutboxEntryRequest {
  readonly discardedAt: string;
  readonly reason: string;
}

export const createOutboxEntry = (request: CreateOutboxEntryRequest): OutboxEntry => {
  const maxAttempts = request.maxAttempts ?? 3;
  assertRequiredString(request.id, "Outbox entry id");
  assertRequiredString(request.operation, "Outbox operation");
  assertRequiredString(request.idempotencyKey, "Outbox idempotency key");
  assertRequiredString(request.correlationId, "Outbox correlation id");
  assertRequiredString(request.createdAt, "Outbox created timestamp");
  assertRetryBudget(maxAttempts);

  return {
    id: request.id,
    operation: request.operation,
    payload: request.payload,
    payloadSummary: summarizeOutboxPayload(request.payload),
    idempotencyKey: request.idempotencyKey,
    correlationId: request.correlationId,
    status: "pending",
    attemptCount: 0,
    maxAttempts,
    createdAt: request.createdAt,
    updatedAt: request.createdAt
  };
};

export const summarizeOutboxPayload = (payload: OutboxPayload): OutboxPayloadSummary => {
  const fieldPaths: string[] = [];
  const redactedFieldPaths: string[] = [];

  collectFieldPaths(payload, "", fieldPaths, redactedFieldPaths);

  return {
    format: "redacted-json",
    fieldPaths: Array.from(new Set(fieldPaths)).sort(),
    redactedFieldPaths: Array.from(new Set(redactedFieldPaths)).sort(),
    sizeBytes: serializedSize(payload)
  };
};

export const retryOutboxEntry = (
  entry: OutboxEntry,
  request: RetryOutboxEntryRequest
): OutboxEntry => {
  assertRequiredString(request.retriedAt, "Outbox retry timestamp");

  return {
    ...entry,
    status: transitionOutboxEntryStatus(entry, "retry"),
    attemptCount: entry.attemptCount + 1,
    updatedAt: request.retriedAt,
    nextAttemptAt: undefined,
    succeededAt: undefined,
    discardedAt: undefined,
    discardReason: undefined
  };
};

export const succeedOutboxEntry = (
  entry: OutboxEntry,
  request: SucceedOutboxEntryRequest
): OutboxEntry => {
  assertRequiredString(request.succeededAt, "Outbox success timestamp");

  return {
    ...entry,
    status: transitionOutboxEntryStatus(entry, "succeed"),
    updatedAt: request.succeededAt,
    nextAttemptAt: undefined,
    lastError: undefined,
    succeededAt: request.succeededAt,
    discardedAt: undefined,
    discardReason: undefined
  };
};

export const failOutboxEntry = (
  entry: OutboxEntry,
  request: FailOutboxEntryRequest
): OutboxEntry => {
  assertRequiredString(request.failedAt, "Outbox failure timestamp");
  assertRequiredString(request.error, "Outbox failure error");

  return {
    ...entry,
    status: transitionOutboxEntryStatus(entry, "fail"),
    updatedAt: request.failedAt,
    nextAttemptAt: request.nextAttemptAt,
    lastError: request.error,
    succeededAt: undefined,
    discardedAt: undefined,
    discardReason: undefined
  };
};

export const discardOutboxEntry = (
  entry: OutboxEntry,
  request: DiscardOutboxEntryRequest
): OutboxEntry => {
  assertRequiredString(request.discardedAt, "Outbox discard timestamp");
  assertRequiredString(request.reason, "Outbox discard reason");

  return {
    ...entry,
    status: transitionOutboxEntryStatus(entry, "discard"),
    updatedAt: request.discardedAt,
    nextAttemptAt: undefined,
    succeededAt: undefined,
    discardedAt: request.discardedAt,
    discardReason: request.reason
  };
};

export const isOutboxEntryReady = (entry: OutboxEntry, readyAt: string): boolean => {
  if (!isOutboxStatusReadyForReplay(entry.status) || !canTransitionOutboxEntry(entry, "retry")) {
    return false;
  }

  return !entry.nextAttemptAt || entry.nextAttemptAt <= readyAt;
};

export const isOutboxEntryUnresolved = (entry: OutboxEntry): boolean =>
  isOutboxStatusUnresolved(entry.status);

export const isOutboxEntryTerminal = (entry: OutboxEntry): boolean =>
  isOutboxStatusTerminal(entry.status);

const assertRequiredString = (value: string, label: string): void => {
  if (value.trim().length === 0) {
    throw new Error(`${label} is required.`);
  }
};

const assertRetryBudget = (maxAttempts: number): void => {
  if (!Number.isInteger(maxAttempts) || maxAttempts <= 0) {
    throw new Error("Outbox retry budget must be a positive integer.");
  }
};

const collectFieldPaths = (
  value: unknown,
  prefix: string,
  fieldPaths: string[],
  redactedFieldPaths: string[]
): void => {
  if (!isRecord(value)) {
    if (prefix) {
      fieldPaths.push(prefix);
    }
    return;
  }

  const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
  if (entries.length === 0 && prefix) {
    fieldPaths.push(prefix);
    return;
  }

  for (const [key, child] of entries) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isSensitiveFieldName(key)) {
      fieldPaths.push(path);
      redactedFieldPaths.push(path);
      continue;
    }

    if (isRecord(child)) {
      collectFieldPaths(child, path, fieldPaths, redactedFieldPaths);
      continue;
    }

    fieldPaths.push(path);
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isSensitiveFieldName = (fieldName: string): boolean => {
  const normalized = fieldName.toLowerCase();
  return (
    normalized.includes("token") ||
    normalized.includes("secret") ||
    normalized.includes("password") ||
    normalized.includes("credential") ||
    normalized.includes("authorization") ||
    normalized === "auth" ||
    normalized === "apikey" ||
    normalized === "api-key" ||
    normalized === "pat" ||
    normalized === "email"
  );
};

const serializedSize = (value: unknown): number => {
  try {
    return JSON.stringify(value)?.length ?? 0;
  } catch {
    return 0;
  }
};
