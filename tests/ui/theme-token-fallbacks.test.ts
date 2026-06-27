import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("theme token fallbacks", () => {
  it("maps Figma plugin color tokens through local fallback aliases", () => {
    const css = readFileSync("src/app/styles.css", "utf8");
    const figmaVariableLines = css
      .split(/\r?\n/)
      .filter((line) => line.includes("var(--figma-color"));

    expect(css).toContain("--figops-bg: var(--figma-color-bg, #ffffff);");
    expect(css).toContain("--figops-text: var(--figma-color-text, #1e1e1e);");
    expect(css).toContain("--figops-bg-brand: var(--figma-color-bg-brand, #0d6efd);");
    expect(figmaVariableLines.every((line) => line.trim().startsWith("--figops-"))).toBe(true);
  });
});
