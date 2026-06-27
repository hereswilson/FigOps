import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

describe("Ardalis architecture refactor governance", () => {
  it("keeps the Ardalis critique converted into concrete TDD refactor todos", () => {
    const path = "docs/ardalis-architecture-refactor-todos.md";

    expect(existsSync(join(workspaceRoot, ...path.split("/")))).toBe(true);

    const checklist = readWorkspaceFile(path);

    [
      "Domain Model Richness",
      "Domain Events",
      "PublicAPI Contract Stability",
      "Shared Kernel Boundaries",
      "Use Case Thickness",
      "Provider Depth Honesty",
      "Verification Gates"
    ].forEach((section) => {
      expect(checklist).toContain(`## ${section}`);
    });

    expect(checklist).toContain("Red");
    expect(checklist).toContain("Green");
    expect(checklist).toContain("Refactor");
    expect(checklist).toContain("Subagent-safe ownership");
  });

  it("links the Ardalis refactor checklist from the main plan checklist", () => {
    const planChecklist = readWorkspaceFile("docs/plan-checklist.md");

    expect(planChecklist).toContain("docs/ardalis-architecture-refactor-todos.md");
  });

  it("keeps the Ardalis checklist free of stale unchecked process todos", () => {
    const checklist = readWorkspaceFile("docs/ardalis-architecture-refactor-todos.md");

    expect(checklist).not.toContain("- [ ]");
  });
});
