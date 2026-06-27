import { redactSensitiveText } from "@core/errors/AppError";

export const auditEventKinds = [
  "link",
  "comment",
  "spec",
  "status",
  "qa",
  "retry",
  "discard"
] as const;

export type AuditEventKind = (typeof auditEventKinds)[number];

export type AuditMetadataValue =
  | string
  | number
  | boolean
  | null
  | readonly AuditMetadataValue[]
  | {
      readonly [key: string]: AuditMetadataValue;
    };

export type AuditMetadata = Record<string, AuditMetadataValue>;

export interface AuditSanitizationOptions {
  readonly maxArrayItems?: number;
  readonly maxDepth?: number;
  readonly maxMetadataKeys?: number;
  readonly maxStringLength?: number;
}

export interface LocalAuditEventDraft {
  readonly kind: AuditEventKind;
  readonly fileKey: string;
  readonly itemId?: string;
  readonly nodeId?: string;
  readonly correlationId: string;
  readonly occurredAt: string;
  readonly summary: string;
  readonly metadata?: Record<string, unknown>;
}

export interface LocalAuditEvent {
  readonly kind: AuditEventKind;
  readonly fileKey: string;
  readonly itemId?: string;
  readonly nodeId?: string;
  readonly correlationId: string;
  readonly occurredAt: string;
  readonly summary: string;
  readonly metadata: AuditMetadata;
}

export interface LocalAuditTimelineRepositoryOptions {
  readonly maxEventsPerFile?: number;
}

export interface LocalAuditTimelineListRequest {
  readonly fileKey: string;
  readonly kind?: AuditEventKind;
  readonly itemId?: string;
  readonly nodeId?: string;
  readonly correlationId?: string;
}

export interface LocalAuditTimelineRepository {
  append(draft: LocalAuditEventDraft): Promise<LocalAuditEvent>;
  list(request: LocalAuditTimelineListRequest): Promise<readonly LocalAuditEvent[]>;
}

const auditEventKindSet: ReadonlySet<string> = new Set(auditEventKinds);
const redactedValue = "[redacted]";
const truncatedSuffix = " [truncated]";
const defaultMaxArrayItems = 20;
const defaultMaxDepth = 4;
const defaultMaxMetadataKeys = 16;
const defaultMaxStringLength = 500;
const defaultIdentifierMaxLength = 160;

const sensitiveMetadataKeys = new Set([
  "apikey",
  "apitoken",
  "authorization",
  "clientsecret",
  "code",
  "password",
  "pat",
  "refreshtoken",
  "sig",
  "signature",
  "token"
]);

export const createLocalAuditEvent = (
  draft: LocalAuditEventDraft,
  options: AuditSanitizationOptions = {}
): LocalAuditEvent => {
  const itemId = normalizeOptionalAuditIdentifier("Tracked item ID", draft.itemId);
  const nodeId = normalizeOptionalAuditIdentifier("Figma node ID", draft.nodeId);

  return {
    kind: normalizeAuditEventKind(draft.kind),
    fileKey: normalizeAuditIdentifier("File key", draft.fileKey),
    ...(itemId ? { itemId } : {}),
    ...(nodeId ? { nodeId } : {}),
    correlationId: normalizeAuditIdentifier("Correlation ID", draft.correlationId),
    occurredAt: normalizeAuditTimestamp(draft.occurredAt),
    summary: sanitizeAuditText(requireAuditText("Audit event summary", draft.summary), options),
    metadata: sanitizeAuditMetadata(draft.metadata ?? {}, options)
  };
};

export const normalizeAuditEventKind = (kind: AuditEventKind): AuditEventKind => {
  if (!auditEventKindSet.has(String(kind))) {
    throw new Error("Unsupported audit event kind.");
  }

  return kind;
};

export const normalizeAuditIdentifier = (
  label: string,
  value: string,
  maxLength = defaultIdentifierMaxLength
): string => {
  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`${label} is required.`);
  }

  if (hasControlCharacters(normalized)) {
    throw new Error(`${label} cannot contain control characters.`);
  }

  return truncateText(redactSensitiveText(normalized), maxLength);
};

export const normalizeOptionalAuditIdentifier = (
  label: string,
  value: string | undefined,
  maxLength = defaultIdentifierMaxLength
): string | undefined => {
  if (value === undefined) {
    return undefined;
  }

  const normalized = value.trim();
  if (!normalized) {
    return undefined;
  }

  return normalizeAuditIdentifier(label, normalized, maxLength);
};

export const normalizeAuditTimestamp = (value: string): string => {
  const timestamp = normalizeAuditIdentifier("Audit event timestamp", value);
  const parsed = Date.parse(timestamp);
  if (Number.isNaN(parsed)) {
    throw new Error("Audit event timestamp must be a valid date.");
  }

  return new Date(parsed).toISOString();
};

export const sanitizeAuditText = (
  value: string,
  options: AuditSanitizationOptions = {}
): string => {
  const maxStringLength = options.maxStringLength ?? defaultMaxStringLength;
  return truncateText(redactSensitiveText(removeUnsafeControlCharacters(value)), maxStringLength);
};

export const sanitizeAuditMetadata = (
  metadata: Record<string, unknown>,
  options: AuditSanitizationOptions = {}
): AuditMetadata => {
  const sanitized = sanitizeMetadataObject(metadata, options, 0);
  return sanitized ?? {};
};

const sanitizeMetadataObject = (
  value: Record<string, unknown>,
  options: AuditSanitizationOptions,
  depth: number
): AuditMetadata | undefined => {
  if (depth > (options.maxDepth ?? defaultMaxDepth)) {
    return undefined;
  }

  const maxMetadataKeys = options.maxMetadataKeys ?? defaultMaxMetadataKeys;
  const entries = Object.entries(value).slice(0, maxMetadataKeys);
  const result: AuditMetadata = {};

  entries.forEach(([key, rawValue]) => {
    const normalizedKey = sanitizeMetadataKey(key);
    if (!normalizedKey) {
      return;
    }

    const sanitizedValue = sanitizeMetadataValue(rawValue, options, normalizedKey, depth + 1);
    if (sanitizedValue !== undefined) {
      result[normalizedKey] = sanitizedValue;
    }
  });

  return result;
};

const sanitizeMetadataValue = (
  value: unknown,
  options: AuditSanitizationOptions,
  key: string | undefined,
  depth: number
): AuditMetadataValue | undefined => {
  if (depth > (options.maxDepth ?? defaultMaxDepth)) {
    return undefined;
  }

  if (key && isSensitiveMetadataKey(key)) {
    return redactedValue;
  }

  if (value === null) {
    return null;
  }

  if (typeof value === "string") {
    return sanitizeAuditText(value, options);
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    const maxArrayItems = options.maxArrayItems ?? defaultMaxArrayItems;
    return value
      .slice(0, maxArrayItems)
      .flatMap((item) => {
        const sanitized = sanitizeMetadataValue(item, options, undefined, depth + 1);
        return sanitized === undefined ? [] : [sanitized];
      });
  }

  if (typeof value === "object" && value !== null) {
    return sanitizeMetadataObject(value as Record<string, unknown>, options, depth);
  }

  return undefined;
};

const sanitizeMetadataKey = (key: string): string =>
  truncateText(removeUnsafeControlCharacters(key.trim()), 80);

const isSensitiveMetadataKey = (key: string): boolean => {
  const normalized = key.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return (
    sensitiveMetadataKeys.has(normalized) ||
    normalized.endsWith("apikey") ||
    normalized.endsWith("password") ||
    normalized.endsWith("secret") ||
    normalized.endsWith("signature") ||
    normalized.endsWith("token")
  );
};

const requireAuditText = (label: string, value: string): string => {
  if (!value.trim()) {
    throw new Error(`${label} is required.`);
  }

  return value;
};

const truncateText = (value: string, maxLength: number): string => {
  if (value.length <= maxLength) {
    return value;
  }

  if (maxLength <= 0) {
    return "";
  }

  if (maxLength <= truncatedSuffix.length) {
    return truncatedSuffix.slice(0, maxLength);
  }

  return `${value.slice(0, maxLength - truncatedSuffix.length)}${truncatedSuffix}`;
};

const removeUnsafeControlCharacters = (value: string): string =>
  [...value]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code === 9 || code === 10 || code === 13 || (code > 31 && code !== 127);
    })
    .join("");

const hasControlCharacters = (value: string): boolean =>
  [...value].some((character) => {
    const code = character.charCodeAt(0);
    return code <= 31 || code === 127;
  });
