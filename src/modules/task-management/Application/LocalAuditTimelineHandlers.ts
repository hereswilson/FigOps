import type { Event } from "@core/messaging/contracts";
import { match } from "ts-pattern";
import {
  type AuditEventKind,
  type AuditMetadata,
  type LocalAuditEvent,
  type LocalAuditEventDraft,
  type LocalAuditTimelineListRequest,
  type LocalAuditTimelineRepository
} from "../Domain/LocalAuditTimeline";
import { TaskAuditTimelineUpdatedEvent } from "../PublicAPI/messages";

type Clock = () => Date;
type EventPublisher = (event: Event) => void | Promise<void>;

export type AuditTimelineTone = "info" | "success" | "warning";

export interface LocalAuditTimelineEntryReadModel {
  readonly kind: AuditEventKind;
  readonly kindLabel: string;
  readonly tone: AuditTimelineTone;
  readonly occurredAt: string;
  readonly summary: string;
  readonly itemId?: string;
  readonly nodeId?: string;
  readonly correlationId: string;
  readonly metadata: AuditMetadata;
  readonly safeDiagnostic: string;
}

export interface LocalAuditTimelineReadModel {
  readonly fileKey: string;
  readonly entries: readonly LocalAuditTimelineEntryReadModel[];
  readonly hasEntries: boolean;
}

export interface RecordLocalAuditEventRequest {
  readonly kind: AuditEventKind;
  readonly fileKey?: string;
  readonly itemId?: string;
  readonly nodeId?: string;
  readonly correlationId: string;
  readonly occurredAt?: string;
  readonly summary: string;
  readonly metadata?: Record<string, unknown>;
}

export type GetLocalAuditTimelineRequest = Partial<LocalAuditTimelineListRequest>;

export const defaultLocalAuditFileKey = "current-file";

export class RecordLocalAuditEventHandler {
  constructor(
    private readonly repository: LocalAuditTimelineRepository,
    private readonly publishEvent: EventPublisher = async () => undefined,
    private readonly now: Clock = () => new Date(),
    private readonly defaultFileKey = defaultLocalAuditFileKey
  ) {}

  async handle(request: RecordLocalAuditEventRequest): Promise<LocalAuditTimelineEntryReadModel> {
    const event = await this.repository.append(toAuditDraft(request, this.defaultFileKey, this.now));
    await this.publishEvent(new TaskAuditTimelineUpdatedEvent(event.fileKey));

    return toAuditEntryReadModel(event);
  }
}

export class GetLocalAuditTimelineHandler {
  constructor(
    private readonly repository: LocalAuditTimelineRepository,
    private readonly defaultFileKey = defaultLocalAuditFileKey
  ) {}

  async handle(request: GetLocalAuditTimelineRequest = {}): Promise<LocalAuditTimelineReadModel> {
    const fileKey = request.fileKey ?? this.defaultFileKey;
    const events = await this.repository.list({
      ...request,
      fileKey
    });
    const entries = Array.from(events)
      .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
      .map(toAuditEntryReadModel);

    return {
      fileKey,
      entries,
      hasEntries: entries.length > 0
    };
  }
}

export const toAuditEntryReadModel = (
  event: LocalAuditEvent
): LocalAuditTimelineEntryReadModel => ({
  kind: event.kind,
  kindLabel: labelForAuditKind(event.kind),
  tone: toneForAuditKind(event.kind),
  occurredAt: event.occurredAt,
  summary: event.summary,
  ...(event.itemId ? { itemId: event.itemId } : {}),
  ...(event.nodeId ? { nodeId: event.nodeId } : {}),
  correlationId: event.correlationId,
  metadata: event.metadata,
  safeDiagnostic: createSafeAuditDiagnostic(event)
});

const toAuditDraft = (
  request: RecordLocalAuditEventRequest,
  defaultFileKey: string,
  now: Clock
): LocalAuditEventDraft => ({
  kind: request.kind,
  fileKey: request.fileKey ?? defaultFileKey,
  ...(request.itemId ? { itemId: request.itemId } : {}),
  ...(request.nodeId ? { nodeId: request.nodeId } : {}),
  correlationId: request.correlationId,
  occurredAt: request.occurredAt ?? now().toISOString(),
  summary: request.summary,
  metadata: request.metadata
});

const labelForAuditKind = (kind: AuditEventKind): string =>
  match(kind)
    .with("link", () => "Link")
    .with("comment", () => "Comment")
    .with("spec", () => "Spec")
    .with("status", () => "Status")
    .with("qa", () => "Visual QA")
    .with("retry", () => "Retry")
    .with("discard", () => "Discard")
    .exhaustive();

const toneForAuditKind = (kind: AuditEventKind): AuditTimelineTone =>
  match(kind)
    .with("retry", "discard", () => "warning" as const)
    .with("link", "comment", "spec", "status", () => "success" as const)
    .with("qa", () => "info" as const)
    .exhaustive();

const createSafeAuditDiagnostic = (event: LocalAuditEvent): string =>
  JSON.stringify({
    kind: event.kind,
    fileKey: event.fileKey,
    itemId: event.itemId,
    nodeId: event.nodeId,
    correlationId: event.correlationId,
    occurredAt: event.occurredAt,
    summary: event.summary,
    metadata: event.metadata
  });
