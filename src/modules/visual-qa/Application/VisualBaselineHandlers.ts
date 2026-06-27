import {
  decideVisualBaselineApproval,
  summarizeVisualBaselineApprovals,
  type VisualBaselineApprovalRecord,
  type VisualBaselineApprovalDecidedEvent,
  type VisualBaselineApprovalSummary
} from "../Domain/VisualBaselineApproval";
import type {
  ApproveVisualBaselineCommand,
  GetVisualBaselineSummaryQuery
} from "../PublicAPI/messages";

export interface VisualBaselineApprovalRepository {
  save(record: VisualBaselineApprovalRecord): Promise<VisualBaselineApprovalRecord>;
  list(): Promise<readonly VisualBaselineApprovalRecord[]>;
}

export interface VisualBaselineApprovalDomainEventPublisher {
  publish(event: VisualBaselineApprovalDecidedEvent): Promise<void>;
}

export class InMemoryVisualBaselineApprovalRepository implements VisualBaselineApprovalRepository {
  private records: VisualBaselineApprovalRecord[] = [];

  async save(record: VisualBaselineApprovalRecord): Promise<VisualBaselineApprovalRecord> {
    this.records = [...this.records, record];
    return record;
  }

  async list(): Promise<readonly VisualBaselineApprovalRecord[]> {
    return this.records;
  }
}

export class ApproveVisualBaselineHandler {
  constructor(
    private readonly repository: VisualBaselineApprovalRepository,
    private readonly now: () => Date = () => new Date(),
    private readonly domainEventPublisher?: VisualBaselineApprovalDomainEventPublisher
  ) {}

  async handle(command: ApproveVisualBaselineCommand): Promise<VisualBaselineApprovalRecord> {
    const decision = decideVisualBaselineApproval({
      id: `baseline-${this.now().getTime()}`,
      nodeId: "current-selection",
      targetUrl: command.targetUrl,
      status: command.status,
      viewport: command.viewport,
      theme: command.theme,
      ignoredRegions: [],
      handoffHistoryCorrelationId: "current-handoff",
      diff: {
        width: 1,
        height: 1,
        totalPixels: 1,
        differentPixels: command.status === "accepted" ? 0 : 1,
        differencePercent: command.status === "accepted" ? 0 : 100,
        averageDelta: command.status === "accepted" ? 0 : 1,
        maxDelta: command.status === "accepted" ? 0 : 1,
        passes: command.status === "accepted"
      },
      ...(command.comment ? { comment: command.comment } : {}),
      approvedAt: this.now().toISOString()
    });

    const saved = await this.repository.save(decision.record);
    await Promise.all(
      decision.domainEvents.map((event) =>
        this.domainEventPublisher?.publish(event) ?? Promise.resolve()
      )
    );

    return saved;
  }
}

export class GetVisualBaselineSummaryHandler {
  constructor(private readonly repository: VisualBaselineApprovalRepository) {}

  async handle(_query: GetVisualBaselineSummaryQuery): Promise<VisualBaselineApprovalSummary> {
    return summarizeVisualBaselineApprovals(await this.repository.list());
  }
}
