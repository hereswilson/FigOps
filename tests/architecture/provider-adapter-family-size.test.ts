import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();

const providerFamilyBudgets: Record<string, number> = {
  "src/modules/task-management/Infrastructure/GridTrackerAdapters.ts": 800,
  "src/modules/task-management/Infrastructure/LightweightProjectTrackerAdapters.ts": 800,
  "src/modules/task-management/Infrastructure/ProductPlanningTrackerAdapters.ts": 800,
  "src/modules/task-management/Infrastructure/SourceHostedIssueTrackerAdapters.ts": 800,
  "src/modules/task-management/Infrastructure/TaskToolsTrackerAdapters.ts": 800
};

describe("provider adapter family size", () => {
  it("prevents already-large provider family files from growing further", () => {
    const overBudget = Object.entries(providerFamilyBudgets).flatMap(([path, maxLines]) => {
      const lineCount = readWorkspaceFile(path).trimEnd().split(/\r?\n/).length;
      return lineCount <= maxLines ? [] : [`${path} has ${lineCount} lines; budget is ${maxLines}`];
    });

    expect(overBudget).toEqual([]);
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");
