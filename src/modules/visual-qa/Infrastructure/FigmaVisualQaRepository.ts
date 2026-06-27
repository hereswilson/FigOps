import {
  clampOpacity,
  type OverlayState,
  type QaTarget,
  type VisualMismatch,
  type VisualQaRepository,
  type VisualQaSession
} from "../Domain/VisualQaTypes";

export class FigmaVisualQaRepository implements VisualQaRepository {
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
    this.session = { ...this.session, target };
    await addDevResourceToSelection(url, "Staging target");
    return target;
  }

  async captureOverlay(): Promise<OverlayState> {
    const selection = figma.currentPage.selection[0];
    if (!selection) return this.session.overlay;

    const bytes = await selection.exportAsync({ format: "PNG" });
    const imageDataUrl = `data:image/png;base64,${base64FromBytes(bytes)}`;
    const overlay = {
      ...this.session.overlay,
      imageDataUrl
    };
    this.session = { ...this.session, overlay };
    return overlay;
  }

  async setOverlayOpacity(opacity: number): Promise<OverlayState> {
    const overlay = {
      ...this.session.overlay,
      opacity: clampOpacity(opacity)
    };
    this.session = { ...this.session, overlay };
    return overlay;
  }

  async setOverlayPosition(position: OverlayState["position"]): Promise<OverlayState> {
    const overlay = {
      ...this.session.overlay,
      position
    };
    this.session = { ...this.session, overlay };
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

const base64FromBytes = (bytes: Uint8Array): string => {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
};

const addDevResourceToSelection = async (url: string, name: string): Promise<void> => {
  if (!/^https?:\/\//i.test(url)) {
    return;
  }

  await Promise.all(
    figma.currentPage.selection.map(async (node) => {
      const existing = new Set((await node.getDevResourcesAsync()).map((resource) => resource.url));
      if (!existing.has(url)) {
        await node.addDevResourceAsync(url, name);
      }
    })
  );
};
