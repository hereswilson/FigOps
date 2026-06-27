import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { workflowMap } from "@app/workflows/WorkflowMap";

const rubricPath = join(process.cwd(), "docs/ui-ux-grading-rubric.md");

const readRubric = (): string => readFileSync(rubricPath, "utf8");

const dimensions = [
  "Usability",
  "Learnability",
  "Efficiency",
  "Accessibility",
  "Information architecture",
  "Visual hierarchy",
  "Copy clarity",
  "Consistency",
  "Feedback and status",
  "Error prevention and recovery",
  "Responsiveness",
  "Performance and perceived speed",
  "Visual polish",
  "Outcome fit",
] as const;

const sharedSurfaces = [
  "App shell",
  "Workflow navigation",
  "Pending Sync drawer",
  "Async feedback",
  "Forms and progressive details",
  "Status badges, meters, and tables",
  "Provider content and rich text",
] as const;

const plainLanguageRuleGroups = [
  "Clarity of next action",
  "Predictable patterns",
  "Visible feedback",
  "Safe recovery",
  "Accessible reach",
  "Efficient flow",
  "Real-user validation",
] as const;

const plainLanguageChecklist = [
  "Can a new user understand what to do in a few seconds?",
  "Is the most important action visually clear?",
  "Are labels simple and specific?",
  "Is the layout consistent?",
  "Are mistakes hard to make and easy to fix?",
  "Does it work well on different screen sizes?",
  "Can someone use it without perfect vision, perfect motor control, or a mouse?",
  "Has it been tested by someone who did not design it?",
] as const;

const tensionRules = [
  "Status beats decluttering when the state affects trust or safety.",
  "Speed must not bypass validation, redaction, or review states.",
  "One primary action can coexist with visible recovery actions.",
  "Universal conventions beat local consistency when they conflict.",
  "Automation is the floor; real-user evidence is still required for comprehension claims.",
] as const;

describe("FigOps UI/UX grading rubric", () => {
  it("documents the TDD loop for using the rubric", () => {
    expect(existsSync(rubricPath)).toBe(true);

    const rubric = readRubric();

    expect(rubric).toContain("# FigOps UI/UX Grading Rubric");
    expect(rubric).toContain("Red");
    expect(rubric).toContain("Green");
    expect(rubric).toContain("Refactor");
    expect(rubric).toContain("target score, not a release claim");
  });

  it("maps plain-language UI rules into grouped dimensions without duplicate scoring layers", () => {
    const rubric = readRubric();
    const dimensionsSection = sectionBlock(rubric, "Dimensions");
    const plainLanguageSection = sectionBlock(rubric, "Plain-Language Rule Map");
    const tensionSection = sectionBlock(rubric, "Tension Rules");

    expect(rubric).toContain("Plain-Language Rule Map");
    expect(rubric).toContain(
      "I know what this does, I know where to go next, and I'm not afraid of messing up."
    );
    expect(plainLanguageSection).toContain("Do not score these as separate dimensions");

    for (const group of plainLanguageRuleGroups) {
      expect(plainLanguageSection).toContain(`| ${group} |`);
      expect(dimensionsSection).not.toContain(`| ${group} |`);
    }

    for (const checklistItem of plainLanguageChecklist) {
      expect(plainLanguageSection).toContain(checklistItem);
    }

    for (const rule of tensionRules) {
      expect(tensionSection).toContain(rule);
    }
  });

  it("defines every evaluation dimension with 5/5 acceptance criteria and evidence lanes", () => {
    const rubric = readRubric();

    for (const dimension of dimensions) {
      expect(rubric).toContain(`| ${dimension} |`);
    }

    expect(rubric).toContain("5/5 acceptance");
    expect(rubric).toContain("Automated evidence");
    expect(rubric).toContain("Manual evidence");
  });

  it("covers every workflow view with a 5/5 target and existing test evidence", () => {
    const rubric = readRubric();

    for (const workflow of workflowMap.workflows) {
      expect(rubric).toContain(`| ${workflow.stepLabel} |`);
      expect(rubric).toContain(workflow.panelLabel);
      expect(rubric).toContain(workflow.primaryGoal);

      for (const evidence of workflow.testEvidence) {
        expect(rubric).toContain(evidence);
      }
    }

    const targetRows = rubric
      .split("\n")
      .filter((line) => line.startsWith("| "))
      .filter((line) => line.includes("Target: 5/5"));

    expect(targetRows.length).toBeGreaterThanOrEqual(workflowMap.workflows.length);
  });

  it("covers shared UI surfaces with a 5/5 target", () => {
    const rubric = readRubric();

    for (const sharedSurface of sharedSurfaces) {
      expect(rubric).toContain(`| ${sharedSurface} |`);
    }

    const sharedRows = rubric
      .split("\n")
      .filter((line) => line.startsWith("| "))
      .filter((line) => sharedSurfaces.some((surface) => line.includes(`| ${surface} |`)));

    expect(sharedRows).toHaveLength(sharedSurfaces.length);

    for (const row of sharedRows) {
      expect(row).toContain("Target: 5/5");
    }
  });
});

const sectionBlock = (doc: string, section: string): string => {
  const start = doc.indexOf(`## ${section}`);
  if (start < 0) {
    return "";
  }

  const next = doc.indexOf("\n## ", start + 1);
  return next < 0 ? doc.slice(start) : doc.slice(start, next);
};
