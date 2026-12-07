import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const commandExists = (command) => {
  const lookup = process.platform === "win32" ? "where.exe" : "command";
  const args = process.platform === "win32" ? [command] : ["-v", command];
  const result = spawnSync(lookup, args, { encoding: "utf8", stdio: "ignore" });
  return result.status === 0;
};

const findWinGetOsvScanner = () => {
  if (process.platform !== "win32" || !process.env.LOCALAPPDATA) {
    return null;
  }

  const packagesDir = join(process.env.LOCALAPPDATA, "Microsoft", "WinGet", "Packages");
  if (!existsSync(packagesDir)) {
    return null;
  }

  const packageDir = readdirSync(packagesDir).find((entry) =>
    entry.startsWith("Google.OSVScanner_")
  );
  if (!packageDir) {
    return null;
  }

  const executable = join(packagesDir, packageDir, "osv-scanner.exe");
  return existsSync(executable) ? executable : null;
};

const resolveOsvScannerCommand = () => {
  if (process.env.OSV_SCANNER_BINARY && existsSync(process.env.OSV_SCANNER_BINARY)) {
    return process.env.OSV_SCANNER_BINARY;
  }

  if (commandExists("osv-scanner")) {
    return "osv-scanner";
  }

  return findWinGetOsvScanner();
};

const osvScannerCommand = resolveOsvScannerCommand();

if (!osvScannerCommand) {
  console.warn(
    "OSV scan blocked: osv-scanner is not installed. Install the official OSV-Scanner CLI to enable this advisory scan."
  );
  process.exit(2);
}

const result = spawnSync(osvScannerCommand, ["scan", "source", "-r", "."], {
  encoding: "utf8",
  stdio: "inherit"
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
