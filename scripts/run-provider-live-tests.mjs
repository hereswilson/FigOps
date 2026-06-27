import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const lane = process.argv[2];
const jsonOutput = process.argv.includes("--json");
const validLanes = new Set(["public-read", "sandbox"]);

if (!validLanes.has(lane)) {
  const message = "Usage: node scripts/run-provider-live-tests.mjs <public-read|sandbox> [--json]";
  if (jsonOutput) {
    writeJson({
      lane: lane ?? "unknown",
      releaseEvidenceStatus: "failed",
      status: "failed",
      message
    });
  } else {
    console.error(message);
  }
  process.exit(2);
}

const env = { ...process.env, FIGOPS_RUN_PROVIDER_LIVE_TESTS: lane };

if (lane === "sandbox") {
  if (!env.FIGOPS_PROVIDER_SANDBOX_CONFIG?.trim() && env.FIGOPS_PROVIDER_SANDBOX_CONFIG_PATH?.trim()) {
    env.FIGOPS_PROVIDER_SANDBOX_CONFIG = readFileSync(
      resolve(env.FIGOPS_PROVIDER_SANDBOX_CONFIG_PATH),
      "utf8"
    );
  }

  if (!env.FIGOPS_PROVIDER_SANDBOX_CONFIG?.trim()) {
    const report = buildSandboxConfigBlockedReport();
    if (jsonOutput) {
      writeJson({
        lane,
        releaseEvidenceStatus: "deferred",
        report,
        status: "blocked"
      });
    } else {
      console.error(
        [
          "Blocked: credentialed sandbox provider live tests are deferred until configured.",
          "Set FIGOPS_PROVIDER_SANDBOX_CONFIG or FIGOPS_PROVIDER_SANDBOX_CONFIG_PATH.",
          "See docs/provider-live-testing.md."
        ].join("\n")
      );
    }
    process.exit(0);
  }
}

const testFile =
  lane === "public-read"
    ? "tests/live-providers/public-read.live.test.ts"
    : "tests/live-providers/sandbox.live.test.ts";

const result = spawnSync(
  process.execPath,
  ["node_modules/vitest/vitest.mjs", "run", testFile],
  {
    encoding: jsonOutput ? "utf8" : undefined,
    env,
    stdio: jsonOutput ? ["ignore", "pipe", "pipe"] : "inherit"
  }
);

if (jsonOutput) {
  writeJson({
    lane,
    releaseEvidenceStatus: result.status === 0 ? "passed" : "failed",
    status: result.status === 0 ? "passed" : "failed"
  });
}

process.exit(result.status ?? 1);

function buildSandboxConfigBlockedReport() {
  const findings = [
    {
      code: "provider.live.sandbox_config_missing",
      kind: "sandbox-config",
      message:
        "Credentialed sandbox provider live tests are blocked until FIGOPS_PROVIDER_SANDBOX_CONFIG or FIGOPS_PROVIDER_SANDBOX_CONFIG_PATH is configured.",
      provider: "none",
      sampleOperation: "Load credentialed sandbox config",
      severity: "info",
      status: "blocked",
      target: "FIGOPS_PROVIDER_SANDBOX_CONFIG"
    }
  ];

  return {
    findings,
    generatedAt: new Date().toISOString(),
    summary: {
      blocked: 1,
      errors: 0,
      ok: 0,
      skipped: 0,
      total: 1,
      warnings: 0
    }
  };
}

function writeJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}
