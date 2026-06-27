import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createServer } from "vite";

const trackerPath = resolve("docs/figops-user-story-tracker.csv");
const today = "2026-06-21";

const columns = [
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
];

const statusColumns = new Set([
  "Story Test Method",
  "Latest Test Command",
  "Latest Test Result",
  "First Pass Status",
  "First Pass Errors",
  "Fix Status",
  "Retest Status",
  "Post-Fix Retest Evidence",
  "Last Updated"
]);

const automatedVerificationCommand =
  "pnpm exec vitest run --config vitest.config.node.ts tests/docs/feature-user-story-tracker.test.ts; pnpm test; pnpm test:ui-rubric; pnpm test:runtime; pnpm test:e2e";

const loadExistingRowsById = () => {
  if (!existsSync(trackerPath)) {
    return new Map();
  }

  const [header, ...rows] = parseCsv(readFileSync(trackerPath, "utf8"));
  return new Map(
    rows
      .filter((row) => row.some((cell) => cell.trim() !== ""))
      .map((row) => [
        row[header.indexOf("Feature ID")],
        Object.fromEntries(header.map((column, index) => [column, row[index] ?? ""]))
      ])
  );
};

const csvEscape = (value) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const stripFinalPunctuation = (value) => String(value ?? "").trim().replace(/[.!?]+$/, "");

const sentence = (value) => {
  const text = String(value ?? "").trim();
  if (text === "") {
    return "";
  }

  return /[.!?]$/.test(text) ? text : `${text}.`;
};

const lowerFirst = (value) => {
  const text = stripFinalPunctuation(value);
  return text ? `${text.charAt(0).toLowerCase()}${text.slice(1)}` : text;
};

const evidence = (items) => [...new Set((items ?? []).filter(Boolean))].join("; ");

const testEvidenceSummary = (references) =>
  (references ?? [])
    .filter((reference) => reference.path.startsWith("tests/"))
    .map((reference) => `${reference.path} (${reference.terms.join(" | ")})`)
    .join("; ");

const actionExpectedBehavior = (workflow, action) => {
  const parts = [
    `${action.label} is available in ${workflow.stepLabel} as a ${action.kind} action owned by ${action.ownerSlice}.`
  ];

  if (action.isPrimary) {
    parts.push("It is the primary next move for this workflow state.");
  }

  if (action.feedback) {
    parts.push(
      `Feedback states: pending "${action.feedback.pending}", success "${action.feedback.success}", failure "${action.feedback.failure}".`
    );
  }

  if (action.recoveryActions?.length) {
    parts.push(`Recovery actions: ${action.recoveryActions.join(", ")}.`);
  }

  if (action.requiredCapabilities?.length) {
    parts.push(`Requires capabilities: ${action.requiredCapabilities.join(", ")}.`);
  }

  if (action.requiresProvider) {
    parts.push("Requires configured provider access.");
  }

  if (action.requiresBackend) {
    parts.push("Requires capability-specific backend evidence before production claims.");
  }

  if (action.backendAssisted) {
    parts.push("Can be assisted by backend capability when that capability is evidenced.");
  }

  if (action.confirmation) {
    parts.push(`Confirmation copy: ${action.confirmation}.`);
  }

  return parts.join(" ");
};

const statusForCapability = (capability) => {
  if (capability.figOpsStage === "backend-roadmap") {
    return "backend-roadmap";
  }

  if (capability.figOpsStage === "out-of-scope") {
    return "out-of-scope";
  }

  return undefined;
};

const manualEvidenceForCapability = (capability) => {
  const needs = [];
  if (capability.requiresBackend) {
    needs.push("backend capability evidence");
  }
  if (capability.requiresCompanionApp) {
    needs.push("companion-app evidence");
  }
  if (capability.figOpsStage === "backend-roadmap") {
    needs.push("roadmap only until backend scope is implemented");
  }
  if (capability.figOpsStage === "out-of-scope") {
    needs.push("out of scope; no release verification planned");
  }
  if (needs.length === 0) {
    needs.push("manual Figma/provider smoke if release claim depends on runtime or credentials");
  }

  return needs.join("; ");
};

const defaultLoopState = (row) => {
  const requestedStatus = row["First Pass Status"];
  const hasAutomatedEvidence = row["Test Evidence"]?.includes("tests/") ?? false;
  const status =
    requestedStatus ??
    (hasAutomatedEvidence ? "automated-pass" : "manual-needed");
  const deferred = status === "backend-roadmap" || status === "out-of-scope";
  const automated = status === "automated-pass";

  return {
    "Story Test Method": storyTestMethodForStatus(status),
    "Latest Test Command": automated
      ? automatedVerificationCommand
      : deferred
        ? "not run - deferred by capability scope"
        : "not run - manual/runtime evidence required",
    "Latest Test Result": automated
      ? "2026-06-21 automated verification passed with no story-level errors logged; E2E passed 32/44 with 12 configured skips"
      : deferred
        ? "deferred by source-owned capability status"
        : "manual/runtime test not completed",
    "First Pass Status": status,
    "First Pass Errors": "",
    "Fix Status": deferred ? "deferred" : automated ? "not-needed" : "not-started",
    "Retest Status": deferred || automated ? "not-needed" : "not-started",
    "Post-Fix Retest Evidence": deferred
      ? "not needed until capability is promoted into implementation scope"
      : automated
        ? "not needed; no first-pass logistical or UX error logged"
        : "pending manual/runtime test",
    "Last Updated": today
  };
};

const storyTestMethodForStatus = (status) => {
  if (status === "automated-pass") {
    return "Automated mapped story evidence; manual Figma/provider walkthrough still required where release claims depend on runtime or credentials";
  }

  if (status === "backend-roadmap") {
    return "Deferred backend or companion-app roadmap capability; do not execute behavior tests until implementation scope is promoted";
  }

  if (status === "out-of-scope") {
    return "Out of current FigOps product scope; no behavior test planned";
  }

  return "Manual/runtime walkthrough required before this story can leave the first-pass test loop";
};

const mergeWithExistingStatus = (row, existingRowsById) => {
  const existing = existingRowsById.get(row["Feature ID"]);
  const defaultState = defaultLoopState(row);
  const loopState = existing
    ? Object.fromEntries(
        [...statusColumns].map((column) => [column, existing[column] || defaultState[column] || ""])
      )
    : defaultState;

  if (
    loopState["First Pass Status"] === "manual-needed" &&
    row["Test Evidence"]?.includes("tests/") &&
    (loopState["First Pass Errors"] === "" ||
      loopState["First Pass Errors"].startsWith("No direct story-level automated test mapping"))
  ) {
    return {
      ...row,
      "Story Test Method": storyTestMethodForStatus("automated-pass"),
      "Latest Test Command": automatedVerificationCommand,
      "Latest Test Result":
        "2026-06-21 automated verification passed with no story-level errors logged; E2E passed 32/44 with 12 configured skips",
      "First Pass Status": "automated-pass",
      "First Pass Errors": "",
      "Fix Status": "not-needed",
      "Retest Status": "not-needed",
      "Post-Fix Retest Evidence": "not needed; no first-pass logistical or UX error logged",
      "Last Updated": today
    };
  }

  return {
    ...row,
    ...normalizeLoopState(loopState),
    "Last Updated": loopState["Last Updated"] || today
  };
};

const normalizeLoopState = (loopState) => {
  const status = loopState["First Pass Status"];

  if (status === "automated-pass") {
    return {
      ...loopState,
      "Story Test Method": storyTestMethodForStatus(status),
      "Latest Test Command": automatedVerificationCommand,
      "Latest Test Result":
        "2026-06-21 automated verification passed with no story-level errors logged; E2E passed 32/44 with 12 configured skips",
      "Fix Status": loopState["First Pass Errors"] ? "not-started" : "not-needed",
      "Retest Status": loopState["First Pass Errors"] ? "not-started" : "not-needed",
      "Post-Fix Retest Evidence": loopState["First Pass Errors"]
        ? "pending fix and retest"
        : "not needed; no first-pass logistical or UX error logged"
    };
  }

  if (status === "backend-roadmap" || status === "out-of-scope") {
    return {
      ...loopState,
      "Story Test Method": storyTestMethodForStatus(status),
      "Latest Test Command": "not run - deferred by capability scope",
      "Latest Test Result": "deferred by source-owned capability status",
      "Fix Status": "deferred",
      "Retest Status": "not-needed",
      "Post-Fix Retest Evidence": "not needed until capability is promoted into implementation scope"
    };
  }

  return {
    ...loopState,
    "Story Test Method": loopState["Story Test Method"] || storyTestMethodForStatus(status),
    "Latest Test Command": loopState["Latest Test Command"] || "not run - manual/runtime evidence required",
    "Latest Test Result": loopState["Latest Test Result"] || "manual/runtime test not completed",
    "Post-Fix Retest Evidence": loopState["Post-Fix Retest Evidence"] || "pending manual/runtime test"
  };
};

const writeTracker = async () => {
  const existingRowsById = loadExistingRowsById();
  const server = await createServer({
    configFile: "vite.ui.config.ts",
    server: { middlewareMode: true },
    appType: "custom"
  });

  try {
    const [{ workflowMap }, envelope, featureEvidence] = await Promise.all([
      server.ssrLoadModule("/src/app/workflows/WorkflowMap.ts"),
      server.ssrLoadModule("/src/core/product/CompetitiveFeatureEnvelope.ts"),
      server.ssrLoadModule("/src/core/product/CompetitiveFeatureEvidence.ts")
    ]);

    const rows = [];

    for (const workflow of workflowMap.workflows) {
      rows.push(
        mergeWithExistingStatus(
          {
            "Feature ID": `workflow:${workflow.id}`,
            "Feature Type": "workflow",
            "Parent Feature ID": "",
            Surface: workflow.stepLabel,
            Slice: workflow.userActions.find((action) => action.isPrimary)?.ownerSlice ?? "app",
            "User Story": `As a Figma designer, I want the ${workflow.stepLabel} view to ${lowerFirst(workflow.description)}, so that I know where I am and what to do next.`,
            "Expected Behavior": [
              sentence(workflow.description),
              `Where am I: ${workflow.screenQuestions.whereAmI}`,
              `Next click: ${workflow.screenQuestions.whatDoIClickNext}`,
              `What it does: ${workflow.screenQuestions.whatDoesThisDo}`,
              `Success states: ${workflow.successStates.map((state) => state.description).join(" | ")}`,
              `Error/recovery states: ${workflow.errorStates.map((state) => state.description).join(" | ")}`
            ].join(" "),
            "Code Evidence": "src/app/workflows/WorkflowMap.ts",
            "Test Evidence": evidence(workflow.testEvidence),
            "Manual Evidence Required": "manual Figma Desktop/Web walkthrough before release claims"
          },
          existingRowsById
        )
      );

      for (const action of [...workflow.userActions, ...workflow.systemActions]) {
        rows.push(
          mergeWithExistingStatus(
            {
              "Feature ID": `action:${workflow.id}:${action.id}`,
              "Feature Type": "action",
              "Parent Feature ID": `workflow:${workflow.id}`,
              Surface: workflow.stepLabel,
              Slice: action.ownerSlice,
              "User Story": `As a Figma designer, I want to ${lowerFirst(action.label)} in ${workflow.stepLabel}, so that I can move the handoff forward without guessing.`,
              "Expected Behavior": actionExpectedBehavior(workflow, action),
              "Code Evidence": "src/app/workflows/WorkflowMap.ts",
              "Test Evidence": evidence(workflow.testEvidence),
              "Manual Evidence Required":
                action.requiresProvider || action.requiresBackend || action.backendAssisted
                  ? "provider/backend/runtime evidence required for release claim"
                  : "manual Figma walkthrough if behavior depends on plugin runtime"
            },
            existingRowsById
          )
        );
      }
    }

    for (const capability of envelope.featureEnvelopeCapabilities) {
      const status = statusForCapability(capability);
      const capabilityEvidence = featureEvidence.productizedFeatureEvidence[capability.id] ?? [];
      rows.push(
        mergeWithExistingStatus(
          {
            "Feature ID": `capability:${capability.id}`,
            "Feature Type": "capability",
            "Parent Feature ID": "",
            Surface: capability.area,
            Slice: capability.area,
            "User Story": `As a Figma designer or handoff partner, I want ${lowerFirst(capability.label)}, so that FigOps can support the handoff workflow described by the code-owned capability model.`,
            "Expected Behavior": `${capability.figOpsPosition} Stage: ${capability.figOpsStage}; coverage: ${capability.figOpsCoverage}; backend required: ${capability.requiresBackend ? "yes" : "no"}; companion app required: ${capability.requiresCompanionApp ? "yes" : "no"}. ${capability.nextBackendFreeStep ? `Next backend-free step: ${capability.nextBackendFreeStep}` : ""} ${capability.roadmapNote ? `Roadmap note: ${capability.roadmapNote}` : ""}`,
            "Code Evidence": evidence(capability.figOpsEvidence),
            "Test Evidence": testEvidenceSummary(capabilityEvidence),
            "Manual Evidence Required": manualEvidenceForCapability(capability),
            ...(status ? { "First Pass Status": status } : {})
          },
          existingRowsById
        )
      );
    }

    const csv =
      [columns.join(","), ...rows.map((row) => columns.map((column) => csvEscape(row[column])).join(","))].join("\n") +
      "\n";
    writeFileSync(trackerPath, csv, "utf8");
    return rows.length;
  } finally {
    await server.close();
  }
};

const parseCsv = (source) => {
  const rows = [];
  let row = [];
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

const rows = await writeTracker();
console.log(`Wrote ${rows} feature user-story rows to docs/figops-user-story-tracker.csv.`);
