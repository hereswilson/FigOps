import type { Command, Event, Query } from "@core/messaging/contracts";
import type {
  VisualBaselineApprovalRecord,
  VisualBaselineApprovalStatus,
  VisualBaselineApprovalSummary
} from "./contracts";
import type {
  OverlayState,
  PixelBuffer,
  QaTarget,
  VisualDiffResult,
  VisualMismatch
} from "./contracts";

export const VisualQaMessageTypes = {
  loadTarget: "visualQa.loadTarget",
  captureOverlay: "visualQa.captureOverlay",
  setOverlayOpacity: "visualQa.setOverlayOpacity",
  setOverlayPosition: "visualQa.setOverlayPosition",
  compareSnapshots: "visualQa.compareSnapshots",
  approveBaseline: "visualQa.approveBaseline",
  getBaselineSummary: "visualQa.getBaselineSummary",
  logMismatch: "visualQa.logMismatch",
  mismatchLogged: "visualQa.mismatchLogged"
} as const;

export class LoadQaTargetCommand implements Command<QaTarget> {
  readonly type = VisualQaMessageTypes.loadTarget;
  readonly __response?: QaTarget;

  constructor(readonly url: string) {}
}

export class CaptureOverlaySnapshotQuery implements Query<OverlayState> {
  readonly type = VisualQaMessageTypes.captureOverlay;
  readonly __response?: OverlayState;
}

export class SetOverlayOpacityCommand implements Command<OverlayState> {
  readonly type = VisualQaMessageTypes.setOverlayOpacity;
  readonly __response?: OverlayState;

  constructor(readonly opacity: number) {}
}

export class SetOverlayPositionCommand implements Command<OverlayState> {
  readonly type = VisualQaMessageTypes.setOverlayPosition;
  readonly __response?: OverlayState;

  constructor(readonly position: { readonly x: number; readonly y: number }) {}
}

export class CompareVisualSnapshotsQuery implements Query<VisualDiffResult> {
  readonly type = VisualQaMessageTypes.compareSnapshots;
  readonly __response?: VisualDiffResult;

  constructor(
    readonly baseline: PixelBuffer,
    readonly candidate: PixelBuffer,
    readonly pixelThreshold?: number,
    readonly allowedDifferencePercent?: number
  ) {}
}

export class ApproveVisualBaselineCommand implements Command<VisualBaselineApprovalRecord> {
  readonly type = VisualQaMessageTypes.approveBaseline;
  readonly __response?: VisualBaselineApprovalRecord;

  constructor(
    readonly status: VisualBaselineApprovalStatus,
    readonly targetUrl: string,
    readonly viewport: { readonly width: number; readonly height: number; readonly name: string },
    readonly theme = "current",
    readonly comment?: string
  ) {}
}

export class GetVisualBaselineSummaryQuery implements Query<VisualBaselineApprovalSummary> {
  readonly type = VisualQaMessageTypes.getBaselineSummary;
  readonly __response?: VisualBaselineApprovalSummary;
}

export class LogVisualMismatchEvent implements Event {
  readonly type = VisualQaMessageTypes.logMismatch;

  constructor(readonly mismatch: VisualMismatch) {}
}

export class VisualMismatchLoggedEvent implements Event {
  readonly type = VisualQaMessageTypes.mismatchLogged;

  constructor(readonly mismatch: VisualMismatch) {}
}
