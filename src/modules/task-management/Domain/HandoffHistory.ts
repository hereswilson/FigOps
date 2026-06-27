import {
  type AuditEventKind,
  type AuditMetadata,
  type AuditSanitizationOptions,
  normalizeAuditEventKind,
  normalizeAuditIdentifier,
  normalizeAuditTimestamp,
  normalizeOptionalAuditIdentifier,
  sanitizeAuditMetadata,
  sanitizeAuditText
} from "./LocalAuditTimeline";

export interface HandoffHistoryEntryDraft {
  readonly kind: AuditEventKind;
  readonly nodeId: string;
  readonly itemId?: string;
  readonly provider?: string;
  readonly correlationId: string;
  readonly occurredAt: string;
  readonly summary: string;
  readonly metadata?: Record<string, unknown>;
}

export interface HandoffHistoryEntry {
  readonly kind: AuditEventKind;
  readonly nodeId: string;
  readonly itemId?: string;
  readonly provider?: string;
  readonly correlationId: string;
  readonly occurredAt: string;
  readonly summary: string;
  readonly metadata: AuditMetadata;
}

export interface HandoffHistoryDocument {
  readonly version: 1;
  readonly nodes: Readonly<Record<string, readonly HandoffHistoryEntry[]>>;
}

export interface HandoffHistoryOptions extends AuditSanitizationOptions {
  readonly maxEntriesPerNode?: number;
}

const defaultMaxEntriesPerNode = 20;

export const emptyHandoffHistoryDocument = (): HandoffHistoryDocument => ({
  version: 1,
  nodes: {}
});

export const createHandoffHistoryEntry = (
  draft: HandoffHistoryEntryDraft,
  options: AuditSanitizationOptions = {}
): HandoffHistoryEntry => {
  const itemId = normalizeOptionalAuditIdentifier("Tracked item ID", draft.itemId);
  const provider = normalizeOptionalAuditIdentifier("Provider", draft.provider, 80);

  return {
    kind: normalizeAuditEventKind(draft.kind),
    nodeId: normalizeAuditIdentifier("Figma node ID", draft.nodeId),
    ...(itemId ? { itemId } : {}),
    ...(provider ? { provider } : {}),
    correlationId: normalizeAuditIdentifier("Correlation ID", draft.correlationId),
    occurredAt: normalizeAuditTimestamp(draft.occurredAt),
    summary: sanitizeAuditText(draft.summary, options),
    metadata: sanitizeAuditMetadata(draft.metadata ?? {}, options)
  };
};

export const appendHandoffHistoryEntry = (
  document: HandoffHistoryDocument,
  draft: HandoffHistoryEntryDraft,
  options: HandoffHistoryOptions = {}
): HandoffHistoryDocument => {
  const entry = createHandoffHistoryEntry(draft, options);
  const maxEntriesPerNode = positiveLimit(
    options.maxEntriesPerNode ?? defaultMaxEntriesPerNode,
    defaultMaxEntriesPerNode
  );
  const entriesForNode = [...(document.nodes[entry.nodeId] ?? []), entry].slice(
    -maxEntriesPerNode
  );

  return {
    version: 1,
    nodes: {
      ...document.nodes,
      [entry.nodeId]: entriesForNode
    }
  };
};

export const coerceHandoffHistoryDocument = (
  value: unknown,
  options: HandoffHistoryOptions = {}
): HandoffHistoryDocument => {
  if (!isStoredHandoffDocument(value)) {
    return emptyHandoffHistoryDocument();
  }

  const nodes: Record<string, readonly HandoffHistoryEntry[]> = {};
  const maxEntriesPerNode = positiveLimit(
    options.maxEntriesPerNode ?? defaultMaxEntriesPerNode,
    defaultMaxEntriesPerNode
  );

  Object.entries(value.nodes).forEach(([nodeId, rawEntries]) => {
    if (!Array.isArray(rawEntries)) {
      return;
    }

    let normalizedNodeId: string;
    try {
      normalizedNodeId = normalizeAuditIdentifier("Figma node ID", nodeId);
    } catch {
      return;
    }

    const entries = coerceLatestHandoffEntries(
      rawEntries,
      normalizedNodeId,
      maxEntriesPerNode,
      options
    );

    if (entries.length > 0) {
      nodes[normalizedNodeId] = entries;
    }
  });

  return {
    version: 1,
    nodes
  };
};

export const listHandoffHistoryEntries = (
  document: HandoffHistoryDocument
): readonly HandoffHistoryEntry[] =>
  Object.values(document.nodes)
    .flat()
    .sort((left, right) => left.occurredAt.localeCompare(right.occurredAt));

const coerceLatestHandoffEntries = (
  rawEntries: readonly unknown[],
  normalizedNodeId: string,
  maxEntriesPerNode: number,
  options: HandoffHistoryOptions
): readonly HandoffHistoryEntry[] => {
  const entries: HandoffHistoryEntry[] = [];

  for (let index = rawEntries.length - 1; index >= 0 && entries.length < maxEntriesPerNode; index -= 1) {
    const rawEntry = rawEntries[index];
    if (!isStoredHandoffEntry(rawEntry)) {
      continue;
    }

    try {
      entries.push(
        createHandoffHistoryEntry(
          {
            kind: rawEntry.kind,
            nodeId: normalizedNodeId,
            itemId: rawEntry.itemId,
            provider: rawEntry.provider,
            correlationId: rawEntry.correlationId,
            occurredAt: rawEntry.occurredAt,
            summary: rawEntry.summary,
            metadata: rawEntry.metadata
          },
          options
        )
      );
    } catch {
      continue;
    }
  }

  return entries.reverse();
};

const positiveLimit = (value: number, fallback: number): number =>
  Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;

const isStoredHandoffDocument = (
  value: unknown
): value is { readonly version: 1; readonly nodes: Record<string, unknown> } => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Partial<HandoffHistoryDocument>;
  return candidate.version === 1 && typeof candidate.nodes === "object" && candidate.nodes !== null;
};

const isStoredHandoffEntry = (
  value: unknown
): value is HandoffHistoryEntryDraft & { readonly metadata?: Record<string, unknown> } => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Partial<HandoffHistoryEntryDraft>;
  return (
    typeof candidate.kind === "string" &&
    typeof candidate.correlationId === "string" &&
    typeof candidate.occurredAt === "string" &&
    typeof candidate.summary === "string" &&
    (candidate.itemId === undefined || typeof candidate.itemId === "string") &&
    (candidate.provider === undefined || typeof candidate.provider === "string") &&
    (candidate.metadata === undefined ||
      (typeof candidate.metadata === "object" && candidate.metadata !== null))
  );
};
