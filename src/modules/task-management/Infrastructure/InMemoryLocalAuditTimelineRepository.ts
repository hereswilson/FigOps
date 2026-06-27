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

const defaultMaxEventsPerFile = 200;

export class InMemoryLocalAuditTimelineRepository implements LocalAuditTimelineRepository {
  private readonly eventsByFileKey = new Map<string, LocalAuditEvent[]>();
  private readonly maxEventsPerFile: number;

  constructor(options: LocalAuditTimelineRepositoryOptions = {}) {
    this.maxEventsPerFile = positiveLimit(
      options.maxEventsPerFile ?? defaultMaxEventsPerFile,
      defaultMaxEventsPerFile
    );
  }

  async append(draft: LocalAuditEventDraft): Promise<LocalAuditEvent> {
    const event = createLocalAuditEvent(draft);
    const events = [...(this.eventsByFileKey.get(event.fileKey) ?? []), event].slice(
      -this.maxEventsPerFile
    );
    this.eventsByFileKey.set(event.fileKey, events);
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

    return [...(this.eventsByFileKey.get(fileKey) ?? [])].filter(
      (event) =>
        (request.kind === undefined || event.kind === request.kind) &&
        (itemId === undefined || event.itemId === itemId) &&
        (nodeId === undefined || event.nodeId === nodeId) &&
        (correlationId === undefined || event.correlationId === correlationId)
    );
  }
}

const positiveLimit = (value: number, fallback: number): number =>
  Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
