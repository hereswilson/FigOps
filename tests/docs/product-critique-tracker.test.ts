import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const docPath = "docs/product-critique-tracker.md";

const requiredCritiqueIds = [
  "PC-001",
  "PC-002",
  "PC-003",
  "PC-004",
  "PC-005",
  "PC-006",
  "PC-007",
  "PC-008",
  "PC-009",
  "PC-010",
  "PC-011",
  "PC-012",
  "PC-013",
  "PC-014",
  "PC-015"
] as const;

describe("product critique tracker", () => {
  it("keeps a living critique ledger with explicit status semantics", () => {
    expect(existsSync(join(workspaceRoot, ...docPath.split("/")))).toBe(true);

    const doc = readWorkspaceFile(docPath);

    [
      "Product Critique Tracker",
      "Status Legend",
      "Addressed",
      "Partially addressed",
      "Open",
      "Deferred",
      "Needs evidence",
      "Evidence Strength Legend",
      "Backing strength",
      "Closure Rules"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("tracks every current product critique with status, evidence, and next proof", () => {
    const doc = readWorkspaceFile(docPath);

    requiredCritiqueIds.forEach((id) => {
      const rowPattern = new RegExp("\\|\\s*`" + id + "`\\s*\\|");
      expect(doc, `missing critique row ${id}`).toMatch(rowPattern);
    });

    [
      "Current status",
      "Evidence now",
      "Remaining bar",
      "Next proof",
      "docs/product-activation-pilot-success.md",
      "docs/competitive-feature-envelope.md",
      "docs/workflows/workflow-map.md",
      "tests/ui/workflow-shell.test.tsx",
      "tests/e2e/workflow-map.e2e.ts"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps critique backing tied to refreshed external research", () => {
    const doc = readWorkspaceFile(docPath);

    [
      "External Research Refresh",
      "Figma Code Connect",
      "Figma Dev Mode",
      "Figma MCP server",
      "Tokens Studio",
      "Stark",
      "Storybook",
      "Chromatic",
      "Cloudflare D1",
      "OWASP API Security Top 10",
      "popular plugin speed critique remains a hypothesis"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps backend and provider claims honest in unresolved critique rows", () => {
    const doc = readWorkspaceFile(docPath);

    [
      "backend scaffold exists",
      "OAuth custody",
      "webhooks",
      "shared tenant state",
      "credentialed provider sandbox",
      "manual Figma Desktop/Web",
      "do not mark addressed from docs alone"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records feature notes without turning them into unsupported release claims", () => {
    const doc = readWorkspaceFile(docPath);

    [
      "Strengthening Feature Notes",
      "One-click local `Handoff Package`",
      "Dev Mode native surface",
      "Code Connect and component-mapping companion",
      "Accessibility handoff readiness checks",
      "Storybook/build preview evidence",
      "Responsive intent capture",
      "Token source-of-truth diff",
      "Shared package history and audit trail",
      "They do not create new release claims",
      "Scope guard",
      "Backend-assisted only"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records deep Figma and ecosystem integration boundaries", () => {
    const doc = readWorkspaceFile(docPath);

    [
      "Deep Figma And Ecosystem Integration Notes",
      "integrate deeply with Figma artifacts first",
      "Direct plugin-to-plugin control",
      "Figma node plugin data",
      "Figma shared plugin data",
      "Figma relaunch buttons",
      "Figma variables, styles, components, and variants",
      "Figma Dev Resources",
      "Figma Dev Mode codegen",
      "Tokens Studio shared data",
      "Storybook and Chromatic links",
      "Stark-style accessibility workflow",
      "Backend-assisted shared package history",
      "Do not require developers or designers to install a stack of companion plugins"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");
