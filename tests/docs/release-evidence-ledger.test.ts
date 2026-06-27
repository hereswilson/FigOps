import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const doc = () => readFileSync("docs/release-evidence-ledger.md", "utf8");

const requiredManualReviewRows = [
  "provider-sandbox-review",
  "known-limitations-review",
  "provider-scope-review",
  "designer-walkthrough-review",
  "setup-diagnostics-review",
  "support-safe-troubleshooting-review",
  "manifest-domain-review",
  "deployed-backend-smoke",
  "backend-tenant-security-review",
  "backend-ha-sla-review"
] as const;

describe("release evidence ledger", () => {
  it("defines pass criteria for every release-blocking manual review row", () => {
    const text = doc();

    [
      "Manual Review Pass Criteria",
      "All passed manual evidence rows",
      "Manual Evidence Template",
      "Manual Evidence Freshness",
      "stale manual evidence",
      "Command Evidence Timestamps",
      "--scripts",
      "scoped command evidence refresh",
      "test:runtime,build,figma:preflight",
      "All passed command evidence rows",
      "stale command evidence",
      "newest package input",
      "source-root",
      "required command rows",
      "`--assert-claim local-development-demo`",
      "workflow-chrome-desktop-zero-state",
      "workflow-chrome-zero-state",
      "The checked-in runtime ledger cannot satisfy local-development-demo by itself",
      "valid ISO timestamp",
      "--manual-template",
      "row-specific required fields",
      "manual-results",
      "Duplicate",
      "Unknown",
      "Unsupported status",
      "Manual evidence status values must be explicit strings",
      "Missing review notes",
      "missing row-specific review terms",
      "pass, passed, success, planned, pending, blocked, deferred, skipped, fail, failed, or failure",
      "test:backend",
      "reviewer/date",
      "evidence artifact",
      "not contain secrets",
      "status: pass",
      "timestamp",
      "evidence",
      "notes",
      "local evidence references",
      "must resolve",
      "stay inside the evidence root",
      "before the ledger renders",
      "regular files",
      "External review artifact URLs",
      "HTTPS",
      "credentialed URLs",
      "direct claim evidence",
      "missing artifact provenance rows",
      "Duplicate artifact provenance paths",
      "Unknown artifact provenance paths",
      "Unsupported artifact provenance status values",
      "valid sha256",
      "positive size bytes",
      "valid ISO timestamp",
      "freshnessStatus",
      "stale package artifacts",
      "newest package input",
      "manual rows prove observations after source or package-input changes",
      "manual rows prove observations after the exact package artifacts",
      "newest release artifact",
      "The checked-in runtime ledger has current-package Desktop manual rows",
      "local-development-demo needs separate recorded command evidence and manual evidence after the current artifact timestamps",
      "The scoped command evidence is currently refreshed in `reports/release-results.json`",
      "manual Desktop evidence still needs rerun against the current artifacts",
      "build and figma:preflight command evidence must not predate the newest release artifact",
      "single-line rendered fields",
      "markdown row injection",
      "forged markdown headings, rows, or bullets"
    ].forEach((term) => {
      expect(text).toContain(term);
    });

    expect(text).not.toContain(
      "The checked-in runtime ledger cannot satisfy local-development-demo while older Desktop manual rows are stale relative to current package inputs."
    );

    requiredManualReviewRows.forEach((rowId) => {
      expect(text).toContain(`### ${rowId}`);
      expect(text).toMatch(
        new RegExp(`${escapeRegExp(`### ${rowId}`)}[\\s\\S]*Pass only when`)
      );
    });

    [
      "activation milestone",
      "observed activation path status",
      "value signal understood",
      "expected action",
      "actual action",
      "task completion",
      "where am I",
      "how did I get here",
      "what do I click next",
      "what does this do",
      "critical confusion"
    ].forEach((term) => {
      expect(sectionBlock(text, "designer-walkthrough-review")).toContain(term);
    });

    [
      "runtime evidence",
      "provider scope",
      "backend boundary status",
      "security notes",
      "deferred testing docs"
    ].forEach((term) => {
      expect(sectionBlock(text, "known-limitations-review")).toContain(term);
    });
  });
});

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const sectionBlock = (text: string, heading: string): string => {
  const start = text.indexOf(`### ${heading}`);
  if (start < 0) {
    return "";
  }

  const rest = text.slice(start);
  const next = rest.indexOf("\n### ", 1);
  return next < 0 ? rest : rest.slice(0, next);
};
