export interface QaTarget {
  readonly url: string;
  readonly loadedAt: string;
}

export interface OverlayPosition {
  readonly x: number;
  readonly y: number;
}

export interface OverlayState {
  readonly imageDataUrl?: string;
  readonly opacity: number;
  readonly position: OverlayPosition;
}

export interface VisualMismatch {
  readonly itemId?: string;
  readonly message: string;
  readonly targetUrl?: string;
  readonly overlayState?: OverlayState;
}

export interface PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: ArrayLike<number>;
}

export interface VisualDiffResult {
  readonly width: number;
  readonly height: number;
  readonly totalPixels: number;
  readonly differentPixels: number;
  readonly differencePercent: number;
  readonly averageDelta: number;
  readonly maxDelta: number;
  readonly passes: boolean;
}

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
