import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("OSV scanner wrapper", () => {
  it("uses the official OSV-Scanner command and supports WinGet alias path fallback", () => {
    const wrapper = readFileSync("scripts/run-osv-scanner.mjs", "utf8");

    expect(wrapper).toContain("OSV_SCANNER_BINARY");
    expect(wrapper).toContain("Google.OSVScanner_");
    expect(wrapper).toContain('"scan"');
    expect(wrapper).toContain('"source"');
    expect(wrapper).toContain('"-r"');
  });
});
