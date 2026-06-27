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

export interface VisualQaSession {
  readonly target?: QaTarget;
  readonly overlay: OverlayState;
  readonly mismatches: readonly VisualMismatch[];
}

export interface PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: ArrayLike<number>;
}

export interface VisualDiffOptions {
  readonly pixelThreshold?: number;
  readonly allowedDifferencePercent?: number;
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

export interface VisualQaRepository {
  loadTarget(url: string): Promise<QaTarget>;
  captureOverlay(): Promise<OverlayState>;
  setOverlayOpacity(opacity: number): Promise<OverlayState>;
  setOverlayPosition(position: OverlayPosition): Promise<OverlayState>;
  logMismatch(mismatch: VisualMismatch): Promise<boolean>;
  getSession(): Promise<VisualQaSession>;
}

export const clampOpacity = (opacity: number): number => Math.min(1, Math.max(0, opacity));
