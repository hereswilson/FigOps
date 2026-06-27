import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const evidencePath = "docs/figma-runtime-release-evidence.md";

const requiredEvidenceRows = [
  "desktop-import",
  "web-published-import",
  "dev-mode-codegen",
  "selected-node-codegen",
  "clientstorage-reopen",
  "plugin-data-relaunch",
  "workflow-chrome-desktop-zero-state",
  "workflow-chrome-zero-state",
  "manifest-networkaccess",
  "build-artifact",
  "known-runtime-limitations"
] as const;

const manualEvidenceRows = [
  "desktop-import",
  "web-published-import",
  "dev-mode-codegen",
  "selected-node-codegen",
  "clientstorage-reopen",
  "plugin-data-relaunch",
  "workflow-chrome-desktop-zero-state",
  "workflow-chrome-zero-state"
] as const;
const manualEvidenceRowIds: readonly string[] = manualEvidenceRows;

const requiredManualFields = [
  "Tester:",
  "Date:",
  "OS:",
  "Figma version:",
  "Artifact reference:"
] as const;

const allowedStatuses = ["passed", "pending", "deferred", "blocked"] as const;

type RequiredEvidenceRow = (typeof requiredEvidenceRows)[number];

interface EvidenceRow {
  readonly rowId: string;
  readonly area: string;
  readonly status: string;
  readonly evidence: string;
  readonly scope: string;
  readonly manualFields: string;
  readonly releaseGateRule: string;
}

describe("BP-003 Figma runtime release evidence gate", () => {
  it("keeps a bounded release evidence ledger present and source-backed", () => {
    expect(existsSync(join(workspaceRoot, ...evidencePath.split("/")))).toBe(true);

    const ledger = readWorkspaceFile(evidencePath);

    expect(ledger).toContain("# BP-003 Figma Runtime Release Evidence Gate");
    expect(ledger).toContain("Engineering Value Gate");
    expect(ledger).toContain("docs/bulletproofing-work-packages.md");
    expect(ledger).toContain("docs/bulletproofing-scoreboard.md");
    expect(ledger).toContain("docs/figma-plugin-runtime-investigation.md");
    expect(ledger).toContain("docs/manual-figma-runtime-verification.md");
    expect(ledger).toContain("checked-in evidence");
  });

  it("requires separate runtime evidence rows with status, scope, evidence, manual fields, and release rules", () => {
    const rows = evidenceRows(readWorkspaceFile(evidencePath));

    requiredEvidenceRows.forEach((rowId) => {
      const row = rows[rowId];

      expect(row, `${rowId} should have exactly one evidence row`).toBeDefined();
      expect(
        allowedStatuses.includes(row.status as (typeof allowedStatuses)[number]),
        `${rowId} should use one of ${allowedStatuses.join(", ")}`
      ).toBe(true);
      expect(row.evidence, `${rowId} needs an evidence path, command, or manual artifact`).toMatch(
        /docs\/|tests\/|pnpm |manual artifact|reports\/|dist\//
      );
      expect(row.scope, `${rowId} needs a bounded runtime scope`).not.toBe("");
      expect(row.scope, `${rowId} scope should not be TBD`).not.toMatch(/\bTBD\b/i);
      expect(row.releaseGateRule, `${rowId} needs a release-gate rule`).toMatch(
        /release|Release/
      );
      expect(row.releaseGateRule, `${rowId} needs a concrete readiness rule`).not.toMatch(
        /\bTBD\b/i
      );
    });
  });

  it("requires manual runtime rows to name tester, date, OS, Figma version, and artifact reference", () => {
    const rows = evidenceRows(readWorkspaceFile(evidencePath));

    manualEvidenceRows.forEach((rowId) => {
      const row = rows[rowId];

      requiredManualFields.forEach((field) => {
        expect(
          row.manualFields,
          `${rowId} manual evidence should include ${field}`
        ).toContain(field);
      });
      expect(row.manualFields, `${rowId} manual fields should not be N/A`).not.toMatch(
        /^(not manual|n\/a)$/i
      );
    });
  });

  it("prevents Desktop evidence from implying Web/published readiness", () => {
    const rows = evidenceRows(readWorkspaceFile(evidencePath));
    const desktop = rows["desktop-import"];
    const webPublished = rows["web-published-import"];
    const ledger = readWorkspaceFile(evidencePath);

    expect(desktop.status).toBe("passed");
    expect(desktop.scope).toMatch(/Desktop/i);
    expect(desktop.scope).not.toMatch(/Web\/published|published Web/i);
    expect(webPublished.status).not.toBe("passed");
    expect(webPublished.scope).toMatch(/Web\/published|published Web/i);
    expect(webPublished.releaseGateRule).toMatch(/Desktop evidence cannot imply Web\/published behavior/i);
    expect(ledger).toContain("Desktop evidence cannot imply Web/published behavior");
  });

  it("keeps pending manual evidence from being treated as release-ready", () => {
    const rows = evidenceRows(readWorkspaceFile(evidencePath));
    const pendingManualRows = Object.values(rows).filter(
      (row) => row.status === "pending" && manualEvidenceRowIds.includes(row.rowId)
    );
    const ledger = readWorkspaceFile(evidencePath);

    expect(pendingManualRows.length, "at least one manual runtime row should remain pending").toBeGreaterThan(
      0
    );
    pendingManualRows.forEach((row) => {
      expect(row.releaseGateRule, `${row.rowId} should block release readiness while pending`).toMatch(
        /not release-ready|blocks release readiness|must not be treated as release-ready/i
      );
    });
    expect(ledger).toContain("Pending manual rows must not be treated as release-ready");
  });

  it("records Desktop workflow chrome evidence without implying Web or published coverage", () => {
    const rows = evidenceRows(readWorkspaceFile(evidencePath));
    const desktopWorkflowChrome = rows["workflow-chrome-desktop-zero-state"];

    expect(desktopWorkflowChrome.status).toBe("passed");
    expect(desktopWorkflowChrome.evidence).toContain(
      "docs/manual-figma-runtime-verification.md 2026-06-09 Figma Desktop Workflow Chrome Rerun"
    );
    expect(desktopWorkflowChrome.scope).toMatch(/Figma Desktop local development import/i);
    expect(desktopWorkflowChrome.scope).not.toMatch(/Web\/published|Figma Web/i);
    expect(desktopWorkflowChrome.releaseGateRule).toMatch(
      /Local demo can count this Desktop-only row/
    );
  });

  it("records current-package Desktop import, selected-node codegen, and clientStorage evidence", () => {
    const rows = evidenceRows(readWorkspaceFile(evidencePath));

    [
      ["desktop-import", /2026-06-09 Figma Desktop Current Package Runtime Rerun/],
      ["selected-node-codegen", /2026-06-09 Figma Desktop Current Package Runtime Rerun/],
      ["clientstorage-reopen", /2026-06-09 Figma Desktop Current Package Runtime Rerun/]
    ].forEach(([rowId, evidencePattern]) => {
      const row = rows[rowId as RequiredEvidenceRow];

      expect(row.status, `${rowId} should be refreshed and passed`).toBe("passed");
      expect(row.evidence, `${rowId} should point at the current-package manual run`).toMatch(
        evidencePattern as RegExp
      );
      expect(row.manualFields, `${rowId} should use current-package Desktop timestamp`).toContain(
        "Date: 2026-06-09T18:27:06.403Z"
      );
      expect(row.releaseGateRule, `${rowId} should not imply Web or published coverage`).toMatch(
        /Desktop evidence cannot imply Web\/published behavior|Desktop scope only|Web\/published and Dev Mode gates remain separate/i
      );
    });
  });

  it("keeps broader workflow chrome Desktop/Web evidence pending for release claims", () => {
    const rows = evidenceRows(readWorkspaceFile(evidencePath));
    const workflowChrome = rows["workflow-chrome-zero-state"];

    expect(workflowChrome.status).toBe("pending");
    expect(workflowChrome.evidence).toContain(
      "docs/manual-figma-runtime-verification.md 2026-06-09 Browser UI Smoke After Zero-State Sync Cleanup"
    );
    expect(workflowChrome.scope).toMatch(/Figma Desktop\/Web|Desktop and Web/i);
    expect(workflowChrome.releaseGateRule).toMatch(
      /browser-rendered evidence cannot imply Figma Desktop\/Web runtime behavior/i
    );
  });

  it("makes plugin-data and relaunch manual evidence actionable instead of generic", () => {
    const rows = evidenceRows(readWorkspaceFile(evidencePath));
    const pluginDataRelaunch = rows["plugin-data-relaunch"];

    expect(pluginDataRelaunch.status).toBe("pending");
    [
      "setPluginData",
      "getPluginData",
      "setRelaunchData",
      "relaunch button",
      "run-command reopen",
      "linked task"
    ].forEach((term) => {
      expect(
        `${pluginDataRelaunch.evidence} ${pluginDataRelaunch.scope} ${pluginDataRelaunch.releaseGateRule}`,
        `plugin-data/relaunch row should name ${term}`
      ).toContain(term);
    });
  });

  it("records build artifact provenance as passed through the strict artifact gate", () => {
    const rows = evidenceRows(readWorkspaceFile(evidencePath));
    const buildArtifact = rows["build-artifact"];
    const ledger = readWorkspaceFile(evidencePath);

    expect(buildArtifact.status).toBe("passed");
    expect(buildArtifact.evidence).toContain("pnpm release:evidence:artifacts");
    expect(buildArtifact.evidence).toContain("reports/release-evidence.md");
    expect(buildArtifact.scope).toMatch(/dist\/manifest\.json.*dist\/plugin\.js.*dist\/ui\.html/i);
    expect(buildArtifact.releaseGateRule).toMatch(/regenerate after each build/i);
    expect(ledger).not.toContain("current build artifact provenance. Desktop import");
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

const evidenceRows = (ledger: string): Record<RequiredEvidenceRow, EvidenceRow> => {
  const tableRows = ledger
    .split(/\r?\n/)
    .filter((line) => line.startsWith("| "))
    .filter((line) => !/^\|\s*-/.test(line));
  const header = cells(tableRows[0] ?? "");

  expect(header).toEqual([
    "Row ID",
    "Area",
    "Status",
    "Evidence path/command or manual artifact",
    "Scope",
    "Manual required fields",
    "Release-gate rule"
  ]);

  return tableRows.slice(1).reduce<Record<string, EvidenceRow>>((entries, row) => {
    const [
      rowId,
      area,
      status,
      evidence,
      scope,
      manualFields,
      releaseGateRule
    ] = cells(row);

    entries[rowId] = {
      area,
      evidence,
      manualFields,
      releaseGateRule,
      rowId,
      scope,
      status
    };

    return entries;
  }, {}) as Record<RequiredEvidenceRow, EvidenceRow>;
};

const cells = (row: string): string[] =>
  row
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());
