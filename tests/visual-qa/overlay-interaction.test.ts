import { describe, expect, it } from "vitest";
import {
  nudgeOverlayPosition,
  overlayPositionFromDrag,
  startOverlayDrag
} from "@modules/visual-qa/UI/overlayInteraction";

describe("ghost overlay interaction helpers", () => {
  it("calculates drag positions from the original pointer and overlay position", () => {
    const drag = startOverlayDrag({ x: 2, y: 3 }, { x: 10, y: 20 });

    expect(overlayPositionFromDrag(drag, { x: 35, y: 16 })).toEqual({ x: 27, y: -1 });
  });

  it("nudges overlays with arrow keys and supports larger shift steps", () => {
    expect(nudgeOverlayPosition({ x: 25, y: 6 }, "ArrowRight", false)).toEqual({
      x: 26,
      y: 6
    });
    expect(nudgeOverlayPosition({ x: 25, y: 6 }, "ArrowUp", true)).toEqual({
      x: 25,
      y: -4
    });
    expect(nudgeOverlayPosition({ x: 25, y: 6 }, "Enter", false)).toBeNull();
  });
});
