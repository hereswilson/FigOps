import { describe, expect, it, vi } from "vitest";
import {
  ApproveVisualBaselineCommand,
  ApproveVisualBaselineHandler,
  CompareVisualSnapshotsHandler,
  FigmaVisualQaRepository,
  InMemoryVisualBaselineApprovalRepository,
  InMemoryVisualQaRepository,
  SetOverlayOpacityHandler,
  SetOverlayPositionHandler,
  comparePixelBuffers
} from "@modules/visual-qa";

describe("visual-qa", () => {
  it("clamps ghost overlay opacity", async () => {
    const repository = new InMemoryVisualQaRepository();
    const handler = new SetOverlayOpacityHandler(repository);

    await expect(
      handler.handle({ type: "visualQa.setOverlayOpacity", opacity: 1.8 })
    ).resolves.toMatchObject({ opacity: 1 });

    await expect(
      handler.handle({ type: "visualQa.setOverlayOpacity", opacity: -1 })
    ).resolves.toMatchObject({ opacity: 0 });
  });

  it("updates ghost overlay position through the application handler", async () => {
    const repository = new InMemoryVisualQaRepository();
    const handler = new SetOverlayPositionHandler(repository);

    await expect(
      handler.handle({ type: "visualQa.setOverlayPosition", position: { x: 24, y: -12 } })
    ).resolves.toMatchObject({
      position: { x: 24, y: -12 }
    });
  });

  it("routes baseline approval decisions through the domain invariants", async () => {
    const repository = new InMemoryVisualBaselineApprovalRepository();
    const handler = new ApproveVisualBaselineHandler(
      repository,
      () => new Date("2026-06-04T14:30:00.000Z")
    );

    await expect(
      handler.handle(
        new ApproveVisualBaselineCommand("rejected", "https://staging.example.com/checkout", {
          width: 390,
          height: 844,
          name: "mobile"
        })
      )
    ).rejects.toThrow("Visual baseline rejection reason is required.");
  });

  it("publishes baseline approval domain events after saving the decision", async () => {
    const repository = new InMemoryVisualBaselineApprovalRepository();
    const domainEventPublisher = { publish: vi.fn(async () => undefined) };
    const handler = new ApproveVisualBaselineHandler(
      repository,
      () => new Date("2026-06-04T14:30:00.000Z"),
      domainEventPublisher
    );

    await handler.handle(
      new ApproveVisualBaselineCommand(
        "rejected",
        "https://staging.example.com/checkout",
        {
          width: 390,
          height: 844,
          name: "mobile"
        },
        "light",
        "Mobile button wraps."
      )
    );

    expect(domainEventPublisher.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "VisualBaselineApprovalDecided",
        status: "rejected",
        comment: "Mobile button wraps."
      })
    );
  });

  it("compares RGBA visual snapshots and reports changed pixels", async () => {
    const baseline = {
      width: 2,
      height: 1,
      data: new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255])
    };
    const candidate = {
      width: 2,
      height: 1,
      data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255])
    };

    expect(comparePixelBuffers(baseline, candidate, { pixelThreshold: 0.05 })).toMatchObject({
      totalPixels: 2,
      differentPixels: 1,
      differencePercent: 50,
      passes: false
    });

    await expect(
      new CompareVisualSnapshotsHandler().handle({
        type: "visualQa.compareSnapshots",
        baseline,
        candidate,
        pixelThreshold: 0.05,
        allowedDifferencePercent: 60
      })
    ).resolves.toMatchObject({
      differentPixels: 1,
      passes: true
    });
  });

  it("attaches staging targets as Figma Dev Resources", async () => {
    const node = {
      id: "1:2",
      getDevResourcesAsync: vi.fn(async () => []),
      addDevResourceAsync: vi.fn(async () => undefined)
    };
    vi.stubGlobal("figma", {
      currentPage: {
        selection: [node]
      }
    });

    await new FigmaVisualQaRepository().loadTarget("https://staging.example.test/checkout");

    expect(node.addDevResourceAsync).toHaveBeenCalledWith(
      "https://staging.example.test/checkout",
      "Staging target"
    );
    vi.unstubAllGlobals();
  });
});
