import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Socket supply-chain scan wrapper", () => {
  it("does not consume Socket scan quota unless explicitly enabled", () => {
    const env = {
      ...process.env,
      SOCKET_SCAN_ENABLED: "",
      SOCKET_CLI_API_TOKEN: ""
    };

    const result = spawnSync(process.execPath, ["scripts/run-socket-scan.mjs"], {
      encoding: "utf8",
      env
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toContain("Socket scan skipped");
    expect(result.stderr).toContain("SOCKET_SCAN_ENABLED=1");
    expect(result.stderr).toContain("1,000 scans/month");
    expect(result.stderr).toContain("500 API quota/hour");
  });

  it("requires the documented Socket CLI token variable before scanning", () => {
    const env = {
      ...process.env,
      SOCKET_SCAN_ENABLED: "1",
      SOCKET_CLI_API_TOKEN: ""
    };

    const result = spawnSync(process.execPath, ["scripts/run-socket-scan.mjs"], {
      encoding: "utf8",
      env
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toContain("Missing SOCKET_CLI_API_TOKEN");
  });

  it("uses the noninteractive report command and avoids making the scan the alerts page", () => {
    const wrapper = readFileSync("scripts/run-socket-scan.mjs", "utf8");

    expect(wrapper).toContain('"scan"');
    expect(wrapper).toContain('"create"');
    expect(wrapper).toContain('"--report"');
    expect(wrapper).toContain('"--no-interactive"');
    expect(wrapper).toContain('"--report-level"');
    expect(wrapper).toContain('"--no-set-as-alerts-page"');
    expect(wrapper).toContain('"package.json"');
    expect(wrapper).toContain('"pnpm-lock.yaml"');
  });
});
