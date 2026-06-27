import { spawnSync } from "node:child_process";

const socketCliCommand = process.platform === "win32" ? "socket.cmd" : "socket";
const freePlanGuidance =
  "Socket free plan limits are 1,000 scans/month and 500 API quota/hour; run this only for release, dependency, or CI security checks.";

if (process.env.SOCKET_SCAN_ENABLED !== "1") {
  console.warn(
    `Socket scan skipped. Set SOCKET_SCAN_ENABLED=1 and SOCKET_CLI_API_TOKEN to run it. ${freePlanGuidance}`
  );
  process.exit(0);
}

if (!process.env.SOCKET_CLI_API_TOKEN) {
  console.warn(
    `Socket scan skipped. Missing SOCKET_CLI_API_TOKEN. ${freePlanGuidance}`
  );
  process.exit(0);
}

const args = [
  "scan",
  "create",
  "--report",
  "--no-interactive",
  "--report-level",
  "error",
  "--no-set-as-alerts-page",
  "package.json",
  "pnpm-lock.yaml"
];

const result = spawnSync(socketCliCommand, args, {
  encoding: "utf8",
  stdio: "inherit"
});

if (result.error) {
  console.error(`Socket scan failed to start: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 0);
