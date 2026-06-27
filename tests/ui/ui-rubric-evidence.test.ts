import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { workflowMap } from "@app/workflows/WorkflowMap";
import {
  uiRubricCategories,
  uiRubricEvidenceManifest,
  uiRubricSharedSurfaces
} from "./uiRubricEvidenceManifest";

const workspaceRoot = process.cwd();

const expectedCategoryIds = [
  "figma-runtime",
  "accessibility",
  "provider-sandbox",
  "visual-polish",
  "workflow-comprehension"
] as const;

describe("UI rubric evidence manifest", () => {
  it("defines the deterministic and gated evidence categories", () => {
    expect(uiRubricCategories.map((category) => category.id)).toEqual(expectedCategoryIds);

    for (const category of uiRubricCategories) {
      expect(category.label.trim(), `${category.id} label`).not.toEqual("");
      expect(category.acceptance.trim(), `${category.id} acceptance`).not.toEqual("");
      expect(category.toolingBoundary.trim(), `${category.id} tooling boundary`).not.toEqual("");
    }
  });

  it("covers every workflow view and shared surface", () => {
    const expectedSurfaceIds = [
      ...workflowMap.workflows.map((workflow) => `workflow:${workflow.id}`),
      ...uiRubricSharedSurfaces.map((surface) => `shared:${surface.id}`)
    ].sort();

    const manifestSurfaceIds = [...new Set(uiRubricEvidenceManifest.map((entry) => entry.surfaceId))]
      .sort();

    expect(manifestSurfaceIds).toEqual(expectedSurfaceIds);

    for (const workflow of workflowMap.workflows) {
      const workflowEntries = uiRubricEvidenceManifest.filter(
        (entry) => entry.surfaceId === `workflow:${workflow.id}`
      );
      const evidenceRefs = new Set(
        workflowEntries.flatMap((entry) => [
          ...entry.automatedEvidenceRefs,
          ...entry.manualEvidenceRefs
        ])
      );

      for (const evidence of workflow.testEvidence) {
        expect(
          evidenceRefs.has(evidence),
          `${workflow.id} should carry workflow map evidence ${evidence}`
        ).toBe(true);
      }
    }
  });

  it("requires every surface to have 5/5 evidence metadata for every category", () => {
    const expectedCategorySet = new Set(expectedCategoryIds);

    const surfaceIds = [
      ...workflowMap.workflows.map((workflow) => `workflow:${workflow.id}`),
      ...uiRubricSharedSurfaces.map((surface) => `shared:${surface.id}`)
    ];
    const missingManualGateEntries: string[] = [];

    for (const surfaceId of surfaceIds) {
      const entries = uiRubricEvidenceManifest.filter((entry) => entry.surfaceId === surfaceId);
      expect(entries.map((entry) => entry.categoryId).sort(), `${surfaceId} categories`).toEqual(
        [...expectedCategorySet].sort()
      );

      for (const entry of entries) {
        expect(entry.targetScore, `${surfaceId} ${entry.categoryId} target`).toBe(5);
        expect(entry.acceptance.trim(), `${surfaceId} ${entry.categoryId} acceptance`)
          .not.toEqual("");
        expect(
          entry.automatedEvidenceRefs.length + entry.manualEvidenceRefs.length,
          `${surfaceId} ${entry.categoryId} evidence`
        ).toBeGreaterThan(0);
        expect(entry.verificationCommands.length, `${surfaceId} ${entry.categoryId} commands`)
          .toBeGreaterThan(0);

        if (entry.status !== "automated") {
          if (entry.manualEvidenceRefs.length === 0) {
            missingManualGateEntries.push(`${surfaceId} ${entry.categoryId}`);
          }
        }

        assertEvidenceRefsExist(entry.automatedEvidenceRefs);
        assertEvidenceRefsExist(entry.manualEvidenceRefs);
        assertCommandsExist(entry.verificationCommands);
      }
    }

    expect(missingManualGateEntries).toEqual([]);
  });

  it("keeps every rubric category backed by at least one automated test path", () => {
    for (const categoryId of expectedCategoryIds) {
      const automatedRefs = uiRubricEvidenceManifest
        .filter((entry) => entry.categoryId === categoryId)
        .flatMap((entry) => entry.automatedEvidenceRefs)
        .filter((ref) => ref.startsWith("tests/"));

      expect(automatedRefs.length, `${categoryId} automated test refs`).toBeGreaterThan(0);
    }
  });
});

const assertEvidenceRefsExist = (refs: readonly string[]): void => {
  for (const ref of refs) {
    expect(pathExists(ref), `missing evidence ref ${ref}`).toBe(true);
  }
};

const assertCommandsExist = (commands: readonly string[]): void => {
  const scripts = (JSON.parse(readWorkspaceFile("package.json")) as {
    readonly scripts: Record<string, string>;
  }).scripts;

  for (const command of commands) {
    expect(command.startsWith("pnpm "), `${command} should be a package script command`)
      .toBe(true);
    const script = command.slice("pnpm ".length).trim();
    expect(scripts[script], `${command} package script`).toEqual(expect.any(String));
  }
};

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

const pathExists = (path: string): boolean =>
  existsSync(join(workspaceRoot, ...path.split("/")));
