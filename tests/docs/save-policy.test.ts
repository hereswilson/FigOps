import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const docPath = "docs/save-policy.md";
const readDoc = (): string => readFileSync(join(workspaceRoot, docPath), "utf8");

describe("save policy", () => {
  it("documents the app-wide auto-save, manual-save, and backend-only persistence boundaries", () => {
    expect(existsSync(join(workspaceRoot, docPath))).toBe(true);

    const text = readDoc();

    [
      "FigOps Save Policy",
      "Auto-save",
      "Manual save or explicit action",
      "Backend-only shared persistence",
      "Figma `clientStorage`",
      "Figma node plugin data",
      "Local handoff preview drafts",
      "Provider credentials and setup",
      "Provider writes",
      "Canvas mutations",
      "Shared team package history",
      "OAuth custody"
    ].forEach((term) => {
      expect(text).toContain(term);
    });
  });

  it("keeps local preview drafts local and auto-saved without implying deployed backend support", () => {
    const text = readDoc();

    expect(text).toMatch(
      /Local handoff preview drafts[\s\S]*Auto-save[\s\S]*current user[\s\S]*current device/i
    );
    expect(text).toMatch(
      /Team history[\s\S]*manual publish[\s\S]*deployed backend/i
    );
    expect(text).not.toContain("there is no backend");
  });
});
