import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();

const uiPanelBudgets: Record<string, number> = {
  "src/modules/settings-management/UI/SettingsPanel.tsx": 800,
  "src/modules/task-management/UI/TaskPanel.tsx": 800
};

describe("UI panel size", () => {
  it("keeps panel containers focused enough to test and maintain", () => {
    const overBudget = Object.entries(uiPanelBudgets).flatMap(([path, maxLines]) => {
      const lineCount = readWorkspaceFile(path).trimEnd().split(/\r?\n/).length;
      return lineCount <= maxLines ? [] : [`${path} has ${lineCount} lines; budget is ${maxLines}`];
    });

    expect(overBudget).toEqual([]);
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");
