import type { VisualDiffResult } from "./VisualQaTypes";

export type VisualBaselineApprovalStatus = "accepted" | "rejected";

export interface VisualBaselineViewport {
  readonly width: number;
  readonly height: number;
  readonly name: string;
}

export interface IgnoredVisualRegion {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly reason?: string;
}

export interface VisualBaselineApprovalRequest {
  readonly id: string;
  readonly nodeId: string;
  readonly targetUrl: string;
  readonly status: VisualBaselineApprovalStatus;
  readonly viewport: VisualBaselineViewport;
  readonly theme: string;
  readonly ignoredRegions: readonly IgnoredVisualRegion[];
  readonly handoffHistoryCorrelationId: string;
  readonly diff: VisualDiffResult;
  readonly comment?: string;
  readonly approvedAt: string;
}

export interface VisualBaselineApprovalRecord {
  readonly id: string;
  readonly nodeId: string;
  readonly targetUrl: string;
  readonly status: VisualBaselineApprovalStatus;
  readonly viewport: VisualBaselineViewport;
  readonly theme: string;
  readonly ignoredRegions: readonly IgnoredVisualRegion[];
  readonly handoffHistoryCorrelationId: string;
  readonly diffSummary: {
    readonly differentPixels: number;
    readonly differencePercent: number;
    readonly passes: boolean;
  };
  readonly comment?: string;
  readonly approvedAt: string;
}

export interface VisualBaselineApprovalSummary {
  readonly accepted: number;
  readonly rejected: number;
  readonly latestStatus?: VisualBaselineApprovalStatus;
  readonly latestComment?: string;
  readonly viewportLabels: readonly string[];
}

export interface VisualBaselineApprovalDecidedEvent {
  readonly type: "VisualBaselineApprovalDecided";
  readonly approvalId: string;
  readonly nodeId: string;
  readonly status: VisualBaselineApprovalStatus;
  readonly handoffHistoryCorrelationId: string;
  readonly viewportLabel: string;
  readonly theme: string;
  readonly diffSummary: VisualBaselineApprovalRecord["diffSummary"];
  readonly comment?: string;
  readonly occurredAt: string;
}

export interface VisualBaselineApprovalDecision {
  readonly record: VisualBaselineApprovalRecord;
  readonly domainEvents: readonly VisualBaselineApprovalDecidedEvent[];
}

export const createVisualBaselineApprovalRecord = (
  request: VisualBaselineApprovalRequest
): VisualBaselineApprovalRecord => ({
  id: requiredText(request.id, "Visual baseline id"),
  nodeId: requiredText(request.nodeId, "Figma node id"),
  targetUrl: requiredText(request.targetUrl, "Visual baseline target URL"),
  status: request.status,
  viewport: normalizeViewport(request.viewport),
  theme: requiredText(request.theme, "Visual baseline theme"),
  ignoredRegions: request.ignoredRegions.map(normalizeRegion),
  handoffHistoryCorrelationId: requiredText(
    request.handoffHistoryCorrelationId,
    "Handoff history correlation id"
  ),
  diffSummary: {
    differentPixels: request.diff.differentPixels,
    differencePercent: request.diff.differencePercent,
    passes: request.diff.passes
  },
  ...(request.comment ? { comment: truncate(request.comment, 500) } : {}),
  approvedAt: requiredText(request.approvedAt, "Visual baseline approval timestamp")
});

export const decideVisualBaselineApproval = (
  request: VisualBaselineApprovalRequest
): VisualBaselineApprovalDecision => {
  const decisionRequest =
    request.status === "rejected"
      ? {
          ...request,
          comment: requiredText(request.comment ?? "", "Visual baseline rejection reason")
        }
      : request;
  const record = createVisualBaselineApprovalRecord(decisionRequest);

  return {
    record,
    domainEvents: [createVisualBaselineApprovalDecidedEvent(record)]
  };
};

export const summarizeVisualBaselineApprovals = (
  records: readonly VisualBaselineApprovalRecord[]
): VisualBaselineApprovalSummary => {
  const latest = latestByTimestamp(records, (record) => record.approvedAt);

  return {
    accepted: records.filter((record) => record.status === "accepted").length,
    rejected: records.filter((record) => record.status === "rejected").length,
    ...(latest ? { latestStatus: latest.status } : {}),
    ...(latest?.comment ? { latestComment: latest.comment } : {}),
    viewportLabels: records.map(
      (record) => `${record.viewport.name} ${record.viewport.width}x${record.viewport.height}`
    )
  };
};

const createVisualBaselineApprovalDecidedEvent = (
  record: VisualBaselineApprovalRecord
): VisualBaselineApprovalDecidedEvent => ({
  type: "VisualBaselineApprovalDecided",
  approvalId: record.id,
  nodeId: record.nodeId,
  status: record.status,
  handoffHistoryCorrelationId: record.handoffHistoryCorrelationId,
  viewportLabel: `${record.viewport.name} ${record.viewport.width}x${record.viewport.height}`,
  theme: record.theme,
  diffSummary: record.diffSummary,
  ...(record.comment ? { comment: record.comment } : {}),
  occurredAt: record.approvedAt
});

const normalizeViewport = (viewport: VisualBaselineViewport): VisualBaselineViewport => ({
  width: positiveInteger(viewport.width, "Viewport width"),
  height: positiveInteger(viewport.height, "Viewport height"),
  name: requiredText(viewport.name, "Viewport name")
});

const normalizeRegion = (region: IgnoredVisualRegion): IgnoredVisualRegion => ({
  x: finiteNumber(region.x, "Ignored region x"),
  y: finiteNumber(region.y, "Ignored region y"),
  width: positiveInteger(region.width, "Ignored region width"),
  height: positiveInteger(region.height, "Ignored region height"),
  ...(region.reason ? { reason: truncate(region.reason, 160) } : {})
});

const requiredText = (value: string, label: string): string => {
  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`${label} is required.`);
  }

  return normalized;
};

const positiveInteger = (value: number, label: string): number => {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${label} must be a positive integer.`);
  }

  return value;
};

const finiteNumber = (value: number, label: string): number => {
  if (!Number.isFinite(value)) {
    throw new Error(`${label} must be finite.`);
  }

  return value;
};

const truncate = (value: string, maxLength: number): string =>
  value.length > maxLength ? value.slice(0, maxLength) : value;

const latestByTimestamp = <T>(
  values: readonly T[],
  timestamp: (value: T) => string
): T | undefined =>
  values.reduce<T | undefined>(
    (latest, value) =>
      !latest || timestamp(latest).localeCompare(timestamp(value)) < 0 ? value : latest,
    undefined
  );
