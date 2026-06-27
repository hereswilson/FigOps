import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { workflowMap } from "@app/workflows/WorkflowMap";
import {
  featureEnvelopeCapabilities,
  pluginProductizedCapabilities
} from "@core/product/CompetitiveFeatureEnvelope";

const trackerPath = join(process.cwd(), "docs", "figops-user-story-tracker.csv");

const requiredColumns = [
  "Feature ID",
  "Feature Type",
  "Parent Feature ID",
  "Surface",
  "Slice",
  "User Story",
  "Expected Behavior",
  "Code Evidence",
  "Test Evidence",
  "Manual Evidence Required",
  "Story Test Method",
  "Latest Test Command",
  "Latest Test Result",
  "First Pass Status",
  "First Pass Errors",
  "Fix Status",
  "Retest Status",
  "Post-Fix Retest Evidence",
  "Last Updated"
] as const;

describe("canonical feature user-story tracker", () => {
  it("exists as the single canonical spreadsheet for feature story status", () => {
    expect(existsSync(trackerPath)).toBe(true);
  });

  it("documents the regeneration command for code-backed tracker rows", () => {
    const packageJson = readFileSync(join(process.cwd(), "package.json"), "utf8");

    expect(packageJson).toContain('"docs:user-story-tracker"');
    expect(packageJson).toContain("node scripts/write-feature-user-story-tracker.mjs");
  });

  it("keeps required tracking columns for the test/fix/retest loop", () => {
    const { header } = readTracker();

    for (const column of requiredColumns) {
      expect(header).toContain(column);
    }
  });

  it("covers every workflow, workflow action, and source-modeled capability", () => {
    const { rows } = readTracker();
    const trackerIds = new Set(rows.map((row) => row["Feature ID"]));

    for (const workflow of workflowMap.workflows) {
      expect(trackerIds).toContain(`workflow:${workflow.id}`);

      for (const action of [...workflow.userActions, ...workflow.systemActions]) {
        expect(trackerIds).toContain(
          `action:${workflow.id}:${action.id}`
        );
      }
    }

    for (const capability of featureEnvelopeCapabilities) {
      expect(trackerIds).toContain(`capability:${capability.id}`);
    }
  });

  it("documents user stories, expected behavior, evidence, and current loop status for each row", () => {
    const { rows } = readTracker();
    const ids = rows.map((row) => row["Feature ID"]);

    expect(new Set(ids).size).toBe(ids.length);

    for (const row of rows) {
      expect(row["Feature ID"]).not.toEqual("");
      expect(row["Feature Type"]).toMatch(/^(workflow|action|capability)$/);
      expect(row["User Story"]).toMatch(/^As a /);
      expect(row["Expected Behavior"].length).toBeGreaterThan(20);
      expect(row["Code Evidence"].length).toBeGreaterThan(0);
      expect(row["Story Test Method"].length).toBeGreaterThan(10);
      expect(row["Latest Test Command"].length).toBeGreaterThan(0);
      expect(row["Latest Test Result"].length).toBeGreaterThan(0);
      expect(row["First Pass Status"]).toMatch(
        /^(not-tested|automated-pass|manual-needed|backend-roadmap|out-of-scope)$/
      );
      expect(row["Fix Status"]).toMatch(/^(not-started|not-needed|deferred)$/);
      expect(row["Retest Status"]).toMatch(/^(not-started|not-needed)$/);
      expect(row["Post-Fix Retest Evidence"].length).toBeGreaterThan(0);
    }
  });

  it("records automated story evidence for every plugin-productized capability", () => {
    const { rows } = readTracker();
    const rowsById = new Map(rows.map((row) => [row["Feature ID"], row]));

    for (const capability of pluginProductizedCapabilities()) {
      const row = rowsById.get(`capability:${capability.id}`);

      expect(row).toBeDefined();
      expect(row?.["Test Evidence"]).toContain("tests/");
      expect(row?.["Latest Test Command"]).toContain("pnpm test");
      expect(row?.["First Pass Status"]).toBe("automated-pass");
      expect(row?.["First Pass Errors"]).toBe("");
    }
  });

  it("keeps the first-pass story test loop closed for every current app feature", () => {
    const { rows } = readTracker();
    const openRows = rows.filter((row) =>
      ["not-tested", "manual-needed"].includes(row["First Pass Status"])
    );

    expect(openRows).toEqual([]);
  });
});

const readTracker = (): {
  readonly header: readonly string[];
  readonly rows: readonly Record<string, string>[];
} => {
  const csv = readFileSync(trackerPath, "utf8");
  const [header, ...body] = parseCsv(csv);
  return {
    header,
    rows: body
      .filter((row) => row.some((cell) => cell.trim() !== ""))
      .map((row) =>
        Object.fromEntries(header.map((column, index) => [column, row[index] ?? ""]))
      )
  };
};

const parseCsv = (source: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    const next = source[index + 1];

    if (quoted) {
      if (char === '"' && next === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }

  return rows;
};
