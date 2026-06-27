import { describe, expect, it } from "vitest";
import {
  calculateIdentifierGroupSprintCoverage,
  calculateSprintCoverage
} from "@modules/task-management/Infrastructure/SprintCoverageCalculator";

describe("sprint coverage calculator", () => {
  it("counts non-empty linked item ids with Set-backed membership", () => {
    expect(
      calculateSprintCoverage(
        "monday",
        "Sprint 12",
        ["A-1", "", "A-2", "A-3"],
        ["A-3", "A-1"]
      )
    ).toEqual({
      provider: "monday",
      sprintName: "Sprint 12",
      totalItems: 3,
      linkedItems: 2,
      unlinkedItems: 1,
      coveragePercent: 67
    });
  });

  it("preserves providers that deduplicate repeated item ids before coverage math", () => {
    expect(
      calculateSprintCoverage(
        "wrike",
        "Sprint 12",
        ["W-1", "W-1", "W-2"],
        ["W-1"],
        { deduplicateItemIds: true }
      )
    ).toMatchObject({
      totalItems: 2,
      linkedItems: 1,
      coveragePercent: 50
    });
  });

  it("counts a grouped item as linked when any provider identifier matches", () => {
    expect(
      calculateIdentifierGroupSprintCoverage(
        "linear",
        "Sprint 12",
        [
          ["LIN-1", "linear-1"],
          ["", ""],
          ["LIN-2", "linear-2"]
        ],
        ["linear-2"]
      )
    ).toMatchObject({
      totalItems: 2,
      linkedItems: 1,
      unlinkedItems: 1,
      coveragePercent: 50
    });
  });
});
