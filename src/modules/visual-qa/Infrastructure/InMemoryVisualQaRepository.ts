import {
  clampOpacity,
  type OverlayState,
  type QaTarget,
  type VisualMismatch,
  type VisualQaRepository,
  type VisualQaSession
} from "../Domain/VisualQaTypes";

export class InMemoryVisualQaRepository implements VisualQaRepository {
  private session: VisualQaSession = {
    overlay: {
      opacity: 0.5,
      position: { x: 0, y: 0 }
    },
    mismatches: []
  };

  async loadTarget(url: string): Promise<QaTarget> {
    const target = {
      url,
      loadedAt: new Date().toISOString()
    };
    this.session = {
      ...this.session,
      target
    };
    return target;
  }

  async captureOverlay(): Promise<OverlayState> {
    return this.session.overlay;
  }

  async setOverlayOpacity(opacity: number): Promise<OverlayState> {
    const overlay = {
      ...this.session.overlay,
      opacity: clampOpacity(opacity)
    };
    this.session = {
      ...this.session,
      overlay
    };
    return overlay;
  }

  async setOverlayPosition(position: OverlayState["position"]): Promise<OverlayState> {
    const overlay = {
      ...this.session.overlay,
      position
    };
    this.session = {
      ...this.session,
      overlay
    };
    return overlay;
  }

  async logMismatch(mismatch: VisualMismatch): Promise<boolean> {
    this.session = {
      ...this.session,
      mismatches: [...this.session.mismatches, mismatch]
    };
    return true;
  }

  async getSession(): Promise<VisualQaSession> {
    return this.session;
  }
}
