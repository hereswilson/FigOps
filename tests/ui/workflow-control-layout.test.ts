import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = () => readFileSync("src/app/styles.css", "utf8");

describe("workflow control layout", () => {
  it("locks workflow navigation controls to stable tracks so stage changes do not resize chrome", () => {
    const css = styles();

    expect(css).toContain("--figops-workflow-control-width");
    expect(css).toMatch(
      /\.workflow-guide-actions\s*\{[\s\S]*grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(var\(--figops-workflow-control-width\),\s*1fr\)\)/
    );
    expect(css).toMatch(
      /\.workflow-back-button,\s*\n\.workflow-stage-menu summary\s*\{[\s\S]*min-inline-size:\s*var\(--figops-workflow-control-width\)/
    );
  });

  it("keeps contextual primary actions visually stable without adding duplicate global next buttons", () => {
    const css = styles();

    expect(css).toMatch(
      /\.home-next-action button\s*\{[\s\S]*min-inline-size:\s*var\(--figops-primary-action-width\)/
    );
    expect(css).toMatch(
      /@media \(max-width: 520px\)[\s\S]*\.home-next-action button\s*\{[\s\S]*inline-size:\s*100%/
    );
  });
});
