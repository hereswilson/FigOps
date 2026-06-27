import type { ProductActivationMilestone, WorkflowMap } from "./WorkflowMap";
import { productActivationPath } from "./WorkflowMap";
import type { WorkflowAuditScorecard } from "./WorkflowAuditRubric";

export const generateWorkflowAuditReport = (scorecard: WorkflowAuditScorecard): string => {
  return renderWorkflowAuditReport(undefined, scorecard);
};

export const renderWorkflowAuditReport = (
  _map: WorkflowMap | undefined,
  scorecard: WorkflowAuditScorecard
): string => {
  const lines = [
    "# Workflow Audit Report",
    "",
    "Regenerate with `pnpm docs:workflow-audit`.",
    "",
    `Overall automated score: ${scorecard.overall.score}/${scorecard.overall.maxScore}`,
    `Automated percent: ${scorecard.overall.percent}%`,
    "",
    "## Automated Scorecard",
    "",
    "| Criterion | Status | Score | Summary |",
    "| --- | --- | ---: | --- |",
    ...scorecard.criteria.map(
      (criterion) =>
        `| ${criterion.id} | ${criterion.status} | ${criterion.score}/${criterion.maxScore} | ${criterion.summary} |`
    ),
    "",
    "## Automated Findings",
    "",
    ...automatedFindingLines(scorecard),
    "",
    "## Manual Review Prompts",
    "",
    ...scorecard.manualReviewPrompts.flatMap((prompt) => [
      `### ${prompt.dimension}`,
      "",
      prompt.prompt,
      "",
      `Evidence: ${prompt.sourceRefs.join(", ")}`,
      ""
    ]),
    ...designerWalkthroughTemplateLines(productActivationPath),
    "## Potential Improvements",
    "",
    "- Add workflow risk ratings after the first real designer/developer/PM walkthrough. The current automated score only proves the map has no known objective anti-patterns.",
    "- Add manual Figma Desktop evidence to this report after an import pass, especially for workflow navigation, clientStorage persistence, Dev Mode codegen, and Visual QA iframe behavior.",
    "",
    "## Evidence",
    "",
    "- Source model: `src/app/workflows/WorkflowMap.ts`",
    "- Audit rules: `src/app/workflows/WorkflowAudit.ts`",
    "- Rubric: `src/app/workflows/WorkflowAuditRubric.ts`",
    "- Report renderer: `src/app/workflows/WorkflowAuditReport.ts`",
    "- Market evidence: `docs/workflows/market-backed-workflow.md`",
    "- UI alignment: `tests/ui/workflow-map-ui-alignment.test.tsx`",
    "- Governance: `tests/meta/testing-governance.test.ts`"
  ];

  return `${lines.join("\n").trim()}\n`;
};

const automatedFindingLines = (scorecard: WorkflowAuditScorecard): readonly string[] => {
  const findings = scorecard.criteria.flatMap((criterion) =>
    criterion.findings.map((finding) => ({ criterionId: criterion.id, finding }))
  );

  if (findings.length === 0) {
    return ["No automated workflow findings."];
  }

  return [
    "| Criterion | Severity | Workflow | Action | Finding |",
    "| --- | --- | --- | --- | --- |",
    ...findings.map(
      ({ criterionId, finding }) =>
        `| ${criterionId} | ${finding.severity} | ${finding.workflowId} | ${finding.actionId ?? "-"} | ${finding.message} |`
    )
  ];
};

const designerWalkthroughTemplateLines = (
  milestones: readonly ProductActivationMilestone[]
): readonly string[] => [
  "### Designer Walkthrough Evidence Template",
  "",
  "Use this template when recording the `designer-walkthrough-review` manual release",
  "row. It turns the cognitive walkthrough prompt into auditable release evidence.",
  "",
  "| field | requirement |",
  "| --- | --- |",
  "| participant role | Record designer, developer, PM, or observer role. |",
  "| Figma environment | Record Desktop/Web, Figma version, OS/browser, file type, and plugin build. |",
  "| stage | Record Overview, Connect, Link, Prepare, Map, Generate, Sync, Verify, or Status. |",
  "| activation milestone | Record one of the product activation milestones below when the stage contributes to first value. |",
  "| observed activation path status | Record whether the milestone appeared as Current, Available, Later, hidden, confusing, or not applicable in the Home workflow details. |",
  "| value signal understood | Record whether the participant could explain why the current milestone matters and what useful outcome it proves. |",
  "| expected next action | Record what the participant expected to do before prompting. |",
  "| actual next action | Record what the participant clicked, opened, skipped, or asked about. |",
  "| confusion point | Record unclear labels, repeated controls, hidden recovery, missing status, or provider-console assumptions. |",
  "| task completion | Record pass, fail, assisted, or deferred for the stage. |",
  "| critical confusion unresolved | Record yes/no and link the follow-up issue when the participant could not answer where they were, how they got there, what to click next, or what the action did. |",
  "| release evidence status | Mark pass only when critical workflow confusion has been resolved or explicitly deferred outside the claim. |",
  "",
  "Activation milestones to record:",
  "",
  "| activation milestone | related workflow evidence |",
  "| --- | --- |",
  ...milestones.map(
    (milestone) => `| ${milestone.label} | ${milestone.valueSignal} |`
  ),
  ""
];
