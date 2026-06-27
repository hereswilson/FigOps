import {
  appendHandoffHistoryEntry,
  coerceHandoffHistoryDocument,
  createHandoffHistoryEntry,
  emptyHandoffHistoryDocument,
  listHandoffHistoryEntries,
  type HandoffHistoryDocument,
  type HandoffHistoryEntry,
  type HandoffHistoryEntryDraft,
  type HandoffHistoryOptions
} from "../Domain/HandoffHistory";
import { normalizeAuditIdentifier } from "../Domain/LocalAuditTimeline";

export interface PluginDataHandoffHistoryDocument {
  getPluginData(key: string): string;
  setPluginData(key: string, value: string): void;
}

export interface FigmaDocumentHandoffHistoryRepositoryOptions extends HandoffHistoryOptions {
  readonly maxDocumentBytes?: number;
  readonly maxDocumentEntries?: number;
  readonly pluginDataKey?: string;
}

interface IndexedHandoffHistoryEntry {
  readonly nodeId: string;
  readonly entryIndex: number;
  readonly sequence: number;
  readonly entry: HandoffHistoryEntry;
}

const defaultMaxDocumentBytes = 60_000;
const defaultMaxDocumentEntries = 200;

export class FigmaDocumentHandoffHistoryRepository {
  static readonly pluginDataKey = "figops.handoffHistory.v1";

  private readonly pluginDataKey: string;
  private readonly maxDocumentBytes: number;
  private readonly maxDocumentEntries: number;

  constructor(
    private readonly document: PluginDataHandoffHistoryDocument,
    private readonly options: FigmaDocumentHandoffHistoryRepositoryOptions = {}
  ) {
    this.pluginDataKey = options.pluginDataKey ?? FigmaDocumentHandoffHistoryRepository.pluginDataKey;
    this.maxDocumentBytes = positiveLimit(
      options.maxDocumentBytes ?? defaultMaxDocumentBytes,
      defaultMaxDocumentBytes
    );
    this.maxDocumentEntries = positiveLimit(
      options.maxDocumentEntries ?? defaultMaxDocumentEntries,
      defaultMaxDocumentEntries
    );
  }

  static fromFigmaRoot(
    options: FigmaDocumentHandoffHistoryRepositoryOptions = {}
  ): FigmaDocumentHandoffHistoryRepository {
    return new FigmaDocumentHandoffHistoryRepository(figma.root, options);
  }

  async record(draft: HandoffHistoryEntryDraft): Promise<HandoffHistoryEntry> {
    const entry = createHandoffHistoryEntry(draft, this.options);
    const next = appendHandoffHistoryEntry(this.readDocument(), entry, this.options);
    this.writeDocument(this.enforceDocumentLimits(next));
    return entry;
  }

  async listForNode(nodeId: string): Promise<readonly HandoffHistoryEntry[]> {
    const normalizedNodeId = normalizeAuditIdentifier("Figma node ID", nodeId);
    return [...(this.readDocument().nodes[normalizedNodeId] ?? [])];
  }

  async listDocumentHistory(): Promise<readonly HandoffHistoryEntry[]> {
    return listHandoffHistoryEntries(this.readDocument());
  }

  private readDocument(): HandoffHistoryDocument {
    const raw = this.document.getPluginData(this.pluginDataKey);
    if (!raw) {
      return emptyHandoffHistoryDocument();
    }

    try {
      return this.enforceDocumentLimits(
        coerceHandoffHistoryDocument(JSON.parse(raw) as unknown, this.options)
      );
    } catch {
      return emptyHandoffHistoryDocument();
    }
  }

  private writeDocument(document: HandoffHistoryDocument): void {
    this.document.setPluginData(this.pluginDataKey, JSON.stringify(document));
  }

  private enforceDocumentLimits(document: HandoffHistoryDocument): HandoffHistoryDocument {
    const entryBounded = keepNewestEntries(document, this.maxDocumentEntries);
    return trimToByteLimit(entryBounded, this.maxDocumentBytes);
  }
}

const keepNewestEntries = (
  document: HandoffHistoryDocument,
  maxEntries: number
): HandoffHistoryDocument => {
  const indexedEntries = orderedIndexedEntries(document);
  if (indexedEntries.length <= maxEntries) {
    return document;
  }

  const keep = new Set(
    indexedEntries
      .slice(-maxEntries)
      .map((entry) => entryKey(entry.nodeId, entry.entryIndex))
  );

  return filterEntries(document, (entry) => keep.has(entryKey(entry.nodeId, entry.entryIndex)));
};

const trimToByteLimit = (
  document: HandoffHistoryDocument,
  maxDocumentBytes: number
): HandoffHistoryDocument => {
  let next = document;
  while (serializedByteLength(next) > maxDocumentBytes) {
    const [oldest] = orderedIndexedEntries(next);
    if (!oldest) {
      return next;
    }

    next = filterEntries(
      next,
      (entry) => entryKey(entry.nodeId, entry.entryIndex) !== entryKey(oldest.nodeId, oldest.entryIndex)
    );
  }

  return next;
};

const filterEntries = (
  document: HandoffHistoryDocument,
  predicate: (entry: IndexedHandoffHistoryEntry) => boolean
): HandoffHistoryDocument => {
  const nodes: Record<string, readonly HandoffHistoryEntry[]> = {};

  Object.entries(document.nodes).forEach(([nodeId, entries]) => {
    const kept = entries.filter((entry, entryIndex) =>
      predicate({ nodeId, entryIndex, sequence: 0, entry })
    );
    if (kept.length > 0) {
      nodes[nodeId] = kept;
    }
  });

  return {
    version: 1,
    nodes
  };
};

const orderedIndexedEntries = (
  document: HandoffHistoryDocument
): readonly IndexedHandoffHistoryEntry[] => {
  let sequence = 0;
  return Object.entries(document.nodes)
    .flatMap(([nodeId, entries]) =>
      entries.map((entry, entryIndex) => ({
        nodeId,
        entryIndex,
        sequence: sequence++,
        entry
      }))
    )
    .sort((left, right) => {
      const byTime = left.entry.occurredAt.localeCompare(right.entry.occurredAt);
      return byTime === 0 ? left.sequence - right.sequence : byTime;
    });
};

const entryKey = (nodeId: string, entryIndex: number): string => `${nodeId}\u0000${entryIndex}`;

const serializedByteLength = (document: HandoffHistoryDocument): number =>
  new TextEncoder().encode(JSON.stringify(document)).length;

const positiveLimit = (value: number, fallback: number): number =>
  Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
