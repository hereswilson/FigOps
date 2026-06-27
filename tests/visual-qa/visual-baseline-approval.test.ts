import { describe, expect, it } from "vitest";
import {
  createVisualBaselineApprovalRecord,
  decideVisualBaselineApproval,
  summarizeVisualBaselineApprovals
} from "@modules/visual-qa";

describe("VisualBaselineApproval", () => {
  it("creates bounded local baseline approval records with viewport, theme, ignored regions, and handoff context", () => {
    expect(
      createVisualBaselineApprovalRecord({
        id: "baseline-1",
        nodeId: "checkout",
        targetUrl: "https://staging.example.com/checkout",
        status: "accepted",
        viewport: { width: 1440, height: 900, name: "desktop" },
        theme: "dark",
        ignoredRegions: [{ x: 12, y: 24, width: 80, height: 32, reason: "Clock text" }],
        handoffHistoryCorrelationId: "handoff-123",
        diff: {
          width: 2,
          height: 1,
          totalPixels: 2,
          differentPixels: 0,
          differencePercent: 0,
          averageDelta: 0,
          maxDelta: 0,
          passes: true
        },
        comment: "Approved after hiding dynamic timestamp.",
        approvedAt: "2026-06-04T14:00:00.000Z"
      })
    ).toEqual({
      id: "baseline-1",
      nodeId: "checkout",
      targetUrl: "https://staging.example.com/checkout",
      status: "accepted",
      viewport: { width: 1440, height: 900, name: "desktop" },
      theme: "dark",
      ignoredRegions: [{ x: 12, y: 24, width: 80, height: 32, reason: "Clock text" }],
      handoffHistoryCorrelationId: "handoff-123",
      diffSummary: {
        differentPixels: 0,
        differencePercent: 0,
        passes: true
      },
      comment: "Approved after hiding dynamic timestamp.",
      approvedAt: "2026-06-04T14:00:00.000Z"
    });
  });

  it("summarizes rejected and accepted baselines for a local review panel", () => {
    const records = [
      createVisualBaselineApprovalRecord({
        id: "baseline-1",
        nodeId: "checkout",
        targetUrl: "https://staging.example.com/checkout",
        status: "accepted",
        viewport: { width: 1440, height: 900, name: "desktop" },
        theme: "light",
        ignoredRegions: [],
        handoffHistoryCorrelationId: "handoff-123",
        diff: minimalDiff(true),
        approvedAt: "2026-06-04T14:00:00.000Z"
      }),
      createVisualBaselineApprovalRecord({
        id: "baseline-2",
        nodeId: "checkout",
        targetUrl: "https://staging.example.com/checkout",
        status: "rejected",
        viewport: { width: 390, height: 844, name: "mobile" },
        theme: "light",
        ignoredRegions: [],
        handoffHistoryCorrelationId: "handoff-124",
        diff: minimalDiff(false),
        comment: "Mobile button wraps.",
        approvedAt: "2026-06-04T14:30:00.000Z"
      })
    ];

    expect(summarizeVisualBaselineApprovals(records)).toEqual({
      accepted: 1,
      rejected: 1,
      latestStatus: "rejected",
      latestComment: "Mobile button wraps.",
      viewportLabels: ["desktop 1440x900", "mobile 390x844"]
    });
  });

  it("records a rejected baseline as a domain decision with a handoff event candidate", () => {
    const decision = decideVisualBaselineApproval({
      id: "baseline-2",
      nodeId: "checkout",
      targetUrl: "https://staging.example.com/checkout",
      status: "rejected",
      viewport: { width: 390, height: 844, name: "mobile" },
      theme: "light",
      ignoredRegions: [],
      handoffHistoryCorrelationId: "handoff-124",
      diff: minimalDiff(false),
      comment: "Mobile button wraps.",
      approvedAt: "2026-06-04T14:30:00.000Z"
    });

    expect(decision.record).toMatchObject({
      id: "baseline-2",
      status: "rejected",
      comment: "Mobile button wraps."
    });
    expect(decision.domainEvents).toEqual([
      {
        type: "VisualBaselineApprovalDecided",
        approvalId: "baseline-2",
        nodeId: "checkout",
        status: "rejected",
        handoffHistoryCorrelationId: "handoff-124",
        viewportLabel: "mobile 390x844",
        theme: "light",
        diffSummary: {
          differentPixels: 1,
          differencePercent: 100,
          passes: false
        },
        comment: "Mobile button wraps.",
        occurredAt: "2026-06-04T14:30:00.000Z"
      }
    ]);
  });

  it("requires rejected baseline decisions to carry the reviewer reason into handoff history", () => {
    expect(() =>
      decideVisualBaselineApproval({
        id: "baseline-2",
        nodeId: "checkout",
        targetUrl: "https://staging.example.com/checkout",
        status: "rejected",
        viewport: { width: 390, height: 844, name: "mobile" },
        theme: "light",
        ignoredRegions: [],
        handoffHistoryCorrelationId: "handoff-124",
        diff: minimalDiff(false),
        approvedAt: "2026-06-04T14:30:00.000Z"
      })
    ).toThrow("Visual baseline rejection reason is required.");
  });
});

const minimalDiff = (passes: boolean) => ({
  width: 1,
  height: 1,
  totalPixels: 1,
  differentPixels: passes ? 0 : 1,
  differencePercent: passes ? 0 : 100,
  averageDelta: passes ? 0 : 0.8,
  maxDelta: passes ? 0 : 0.9,
  passes
});
