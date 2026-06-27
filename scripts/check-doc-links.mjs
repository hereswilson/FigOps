#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const hasFlag = (flag) => args.includes(flag);
const valueAfter = (flag) => {
  const index = args.indexOf(flag);
  return index === -1 ? undefined : args[index + 1];
};

const workspaceRoot = process.cwd();

const listMarkdownFiles = (root) => {
  const absolute = join(workspaceRoot, root);
  if (!existsSync(absolute)) {
    return [];
  }
  return readdirSync(absolute).flatMap((entry) => {
    const entryPath = join(absolute, entry);
    const relativePath = join(root, entry).replace(/\\/g, "/");
    return statSync(entryPath).isDirectory()
      ? listMarkdownFiles(relativePath)
      : relativePath.endsWith(".md")
        ? [relativePath]
        : [];
  });
};

export const extractLinks = (content) =>
  Array.from(content.matchAll(/https?:\/\/[^\s)>\]]+/g)).map((match) =>
    match[0].replace(/[.,;:]+$/, "")
  );

const checkUrl = async (url) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetch(url, { method: "HEAD", signal: controller.signal });
    if (response.ok || [301, 302, 303, 307, 308, 403, 405].includes(response.status)) {
      return [];
    }
    return [{ url, severity: "warning", message: `HTTP ${response.status}` }];
  } catch (error) {
    return [{ url, severity: "warning", message: error instanceof Error ? error.message : "request failed" }];
  } finally {
    clearTimeout(timeout);
  }
};

export const buildLinkReport = async ({ files, live }) => {
  const links = files.flatMap((file) => {
    const content = readFileSync(join(workspaceRoot, file), "utf8");
    return extractLinks(content).map((url) => ({ file, url }));
  });

  const findings = [];
  if (live) {
    for (const link of links) {
      const linkFindings = await checkUrl(link.url);
      findings.push(...linkFindings.map((finding) => ({ ...finding, file: link.file })));
    }
  }

  return {
    mode: live ? "live" : "dry",
    files,
    checked: links.length,
    skippedExternal: live ? 0 : links.length,
    findings
  };
};

const fileArg = valueAfter("--file");
const files = fileArg ? [fileArg] : listMarkdownFiles("docs");
const report = await buildLinkReport({ files, live: hasFlag("--live") });

if (hasFlag("--json")) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else {
  process.stdout.write(`Mode: ${report.mode}\n`);
  process.stdout.write(`Files: ${report.files.length}\n`);
  process.stdout.write(`Links: ${report.checked}\n`);
  process.stdout.write(`Skipped external: ${report.skippedExternal}\n`);
  report.findings.forEach((finding) => {
    process.stdout.write(`- ${finding.severity}: ${finding.file} ${finding.url} ${finding.message}\n`);
  });
}

if (report.findings.some((finding) => finding.severity === "error")) {
  process.exitCode = 1;
}
