import type { OverlayState } from "../PublicAPI/contracts";

export type OverlayPosition = OverlayState["position"];

export interface PointerPosition {
  readonly x: number;
  readonly y: number;
}

export interface OverlayDragState {
  readonly pointerStart: PointerPosition;
  readonly overlayStart: OverlayPosition;
}

export const startOverlayDrag = (
  overlayStart: OverlayPosition,
  pointerStart: PointerPosition
): OverlayDragState => ({
  overlayStart,
  pointerStart
});

export const overlayPositionFromDrag = (
  drag: OverlayDragState,
  pointer: PointerPosition
): OverlayPosition => ({
  x: drag.overlayStart.x + pointer.x - drag.pointerStart.x,
  y: drag.overlayStart.y + pointer.y - drag.pointerStart.y
});

export const nudgeOverlayPosition = (
  position: OverlayPosition,
  key: string,
  shiftKey: boolean
): OverlayPosition | null => {
  const step = shiftKey ? 10 : 1;
  const offset = offsetForKey(key, step);
  if (!offset) {
    return null;
  }

  return {
    x: position.x + offset.x,
    y: position.y + offset.y
  };
};

const offsetForKey = (key: string, step: number): OverlayPosition | null => {
  switch (key) {
    case "ArrowDown":
      return { x: 0, y: step };
    case "ArrowLeft":
      return { x: -step, y: 0 };
    case "ArrowRight":
      return { x: step, y: 0 };
    case "ArrowUp":
      return { x: 0, y: -step };
    default:
      return null;
  }
};
