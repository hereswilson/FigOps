import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

describe("OSV scanner wrapper", () => {
  it("reports a missing scanner as blocked instead of a successful scan", () => {
    const result = spawnSync(process.execPath, [resolve("scripts/run-osv-scanner.mjs")], {
      encoding: "utf8",
      env: { ...process.env, PATH: "", LOCALAPPDATA: "", OSV_SCANNER_BINARY: "" }
    });

    expect(result.error).toBeUndefined();
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/blocked.*not installed/i);
  });

  it.each([0, 1, 2, null])("preserves scanner exit status %s without certifying interrupted scans", (status) => {
    const scriptUrl = pathToFileURL(resolve("scripts/run-osv-scanner.mjs")).href;
    const result = spawnSync(process.execPath, ["--input-type=module", "--eval", `
      import childProcess from "node:child_process";
      import { syncBuiltinESMExports } from "node:module";
      childProcess.spawnSync = (_command, args) => {
        if (args[0] !== "scan") return { status: 0 };
        if (JSON.stringify(args) !== JSON.stringify(["scan", "source", "-r", "."])) {
          throw new Error("Unexpected scanner arguments");
        }
        return { status: ${JSON.stringify(status)} };
      };
      syncBuiltinESMExports();
      await import(${JSON.stringify(scriptUrl)});
    `], {
      encoding: "utf8",
      env: { ...process.env, OSV_SCANNER_BINARY: "" }
    });

    expect(result.error).toBeUndefined();
    expect(result.stderr).toBe("");
    expect(result.status).toBe(status ?? 1);
  });

  it("uses the official OSV-Scanner command and supports WinGet alias path fallback", () => {
    const wrapper = readFileSync("scripts/run-osv-scanner.mjs", "utf8");

    expect(wrapper).toContain("OSV_SCANNER_BINARY");
    expect(wrapper).toContain("Google.OSVScanner_");
    expect(wrapper).toContain('"scan"');
    expect(wrapper).toContain('"source"');
    expect(wrapper).toContain('"-r"');
  });
});
