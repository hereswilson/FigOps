import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { arch as osArch, release } from "node:os";
import { join } from "node:path";

const options = parseArgs(process.argv.slice(2));
const status = await getFigmaDesktopStatus();

if (options.json) {
  console.log(JSON.stringify(status, null, 2));
} else {
  printStatus(status);
}

if (
  options.failOnStagedUpdate &&
  status.installedVersion &&
  status.stagedUpdate?.version &&
  compareVersions(status.stagedUpdate.version, status.installedVersion) > 0
) {
  process.exitCode = 1;
}

async function getFigmaDesktopStatus() {
  const installedVersions = getInstalledVersions();
  const installedVersion = installedVersions.at(-1);
  const settings = readDesktopSettings();
  const updateArch = getUpdateArch();
  const osVersion = `10.0.${release().split(".")[2] ?? "0"}`;
  const minUpdateStage =
    Number.isInteger(settings?.minUpdateStage) && settings.minUpdateStage >= 0
      ? settings.minUpdateStage
      : undefined;

  const stagedUpdate =
    installedVersion && minUpdateStage !== undefined
      ? await fetchReleaseJson({ arch: updateArch, localVersion: installedVersion, minUpdateStage, osVersion })
      : undefined;
  const earliestUpdate = installedVersion
    ? await fetchReleaseJson({ arch: updateArch, localVersion: installedVersion, minUpdateStage: 0, osVersion })
    : undefined;
  const directBuild = earliestUpdate?.version
    ? await checkDirectWindowsBuild(earliestUpdate.version)
    : undefined;

  return {
    installedVersion,
    installedVersions,
    lastKnownVersion: settings?.lastKnownVersion,
    minUpdateStage,
    updateArch,
    osVersion,
    stagedUpdate,
    earliestUpdate,
    directBuild,
    wingetVersion: getWingetVersion(),
    msiFeedVersion: await fetchText("https://desktop.figma.com/win/version.txt")
  };
}

function parseArgs(args) {
  return {
    failOnStagedUpdate: args.includes("--fail-on-staged-update"),
    json: args.includes("--json")
  };
}

function getInstalledVersions() {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) {
    return [];
  }

  const figmaDir = join(localAppData, "Figma");
  if (!existsSync(figmaDir)) {
    return [];
  }

  return readdirSync(figmaDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => /^app-(\d+\.\d+\.\d+)$/.exec(entry.name)?.[1])
    .filter(Boolean)
    .sort(compareVersions);
}

function readDesktopSettings() {
  const appData = process.env.APPDATA;
  if (!appData) {
    return undefined;
  }

  const settingsPath = join(appData, "Figma", "settings.json");
  if (!existsSync(settingsPath)) {
    return undefined;
  }

  try {
    return JSON.parse(readFileSync(settingsPath, "utf8"));
  } catch {
    return undefined;
  }
}

function getUpdateArch() {
  return osArch() === "arm64" || process.env.PROCESSOR_ARCHITECTURE === "ARM64" ? "arm64" : "x64";
}

async function fetchReleaseJson({ arch, localVersion, minUpdateStage, osVersion }) {
  const url = new URL("https://desktop.figma.com/win/RELEASE.json");
  url.searchParams.set("id", "Figma");
  url.searchParams.set("localVersion", localVersion);
  url.searchParams.set("arch", arch);
  url.searchParams.set("osVersion", osVersion);
  url.searchParams.set("minUpdateStage", String(minUpdateStage));

  try {
    const response = await fetch(url);
    if (!response.ok) {
      return { error: `${response.status} ${response.statusText}`, url: String(url) };
    }

    return { ...(await response.json()), url: String(url) };
  } catch (error) {
    return { error: errorMessage(error), url: String(url) };
  }
}

async function checkDirectWindowsBuild(version) {
  const url = `https://desktop.figma.com/win/build/Figma-${version}.exe`;

  try {
    const response = await fetch(url, { method: "HEAD" });
    return {
      available: response.ok,
      contentLength: response.headers.get("content-length"),
      lastModified: response.headers.get("last-modified"),
      status: response.status,
      url
    };
  } catch (error) {
    return {
      available: false,
      error: errorMessage(error),
      url
    };
  }
}

async function fetchText(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return undefined;
    }

    return (await response.text()).trim();
  } catch {
    return undefined;
  }
}

function getWingetVersion() {
  if (process.platform !== "win32") {
    return undefined;
  }

  const result = spawnSync("winget", ["show", "--id", "Figma.Figma", "--exact"], {
    encoding: "utf8"
  });

  if (result.error || result.status !== 0) {
    return undefined;
  }

  return /^Version:\s*(.+)$/m.exec(result.stdout)?.[1]?.trim();
}

function printStatus(status) {
  console.log(`Installed Figma Desktop: ${status.installedVersion ?? "not found"}`);
  console.log(`Figma lastKnownVersion: ${status.lastKnownVersion ?? "unknown"}`);
  console.log(`Local minUpdateStage: ${status.minUpdateStage ?? "unknown"}`);
  console.log(`Winget package version: ${status.wingetVersion ?? "unknown"}`);
  console.log(`MSI feed version: ${status.msiFeedVersion ?? "unknown"}`);
  console.log(
    `Figma staged updater version: ${status.stagedUpdate?.version ?? "unknown"}${
      status.stagedUpdate?.rollback ? " (rollback flag)" : ""
    }`
  );
  console.log(
    `Figma earliest rollout candidate: ${status.earliestUpdate?.version ?? "unknown"}${
      status.earliestUpdate?.rollback ? " (rollback flag)" : ""
    }`
  );

  if (status.directBuild) {
    console.log(
      `Direct installer for earliest candidate: ${status.directBuild.available ? "available" : "not available"}${
        status.directBuild.lastModified ? `, ${status.directBuild.lastModified}` : ""
      }`
    );
  }

  if (
    status.installedVersion &&
    status.stagedUpdate?.version &&
    compareVersions(status.stagedUpdate.version, status.installedVersion) > 0
  ) {
    console.log("Update status: staged update is newer than the installed app.");
  } else if (
    status.installedVersion &&
    status.earliestUpdate?.version &&
    compareVersions(status.earliestUpdate.version, status.installedVersion) > 0
  ) {
    console.log("Update status: a newer candidate exists, but it is not offered at this rollout stage.");
  } else {
    console.log("Update status: installed app matches the staged updater and winget signals.");
  }
}

function compareVersions(left, right) {
  const leftParts = String(left).split(".").map(Number);
  const rightParts = String(right).split(".").map(Number);

  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
    const delta = (leftParts[index] || 0) - (rightParts[index] || 0);
    if (delta !== 0) {
      return delta;
    }
  }

  return 0;
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
