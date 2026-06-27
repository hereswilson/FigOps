import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manualChecklist = () => readFileSync("docs/manual-figma-runtime-verification.md", "utf8");

describe("manual Figma runtime verification evidence", () => {
  it("records completed Desktop evidence for backend-free checks that can be verified locally", () => {
    const doc = manualChecklist();
    const evidenceRun = sectionBlock(doc, "2026-06-07 Figma Desktop Re-Import");

    expect(evidenceRun).toContain(
      "- [x] Confirmed real selected-node codegen with a newly selected canvas frame."
    );
    expect(evidenceRun).toContain(
      "- [x] Confirmed saved-settings reopen persistence through `figma.clientStorage`."
    );
  });

  it("keeps credentialed and published-web checks separate from local Desktop evidence", () => {
    const doc = manualChecklist();
    const evidenceRun = sectionBlock(doc, "2026-06-07 Figma Desktop Re-Import");

    expect(evidenceRun).toContain(
      "- [ ] Confirm credentialed provider checks against real customer/sandbox credentials."
    );
    expect(evidenceRun).toContain("- [ ] Confirm Figma Web published-plugin behavior.");
    expect(evidenceRun).not.toContain("Figma Web local-manifest import behavior");
  });

  it("records the current Figma Desktop version check without treating it as import proof", () => {
    const doc = manualChecklist();
    const versionRun = sectionBlock(doc, "2026-06-09 Figma Desktop Version Check");

    expect(versionRun).toContain("- [x] Ran `pnpm figma:desktop:version`.");
    expect(versionRun).toContain("- [x] Recorded installed Figma Desktop version `126.5.5`.");
    expect(versionRun).toContain(
      "- [x] Recorded that version `126.5.6` exists but is not offered at the current rollout stage."
    );
    expect(versionRun).toContain(
      "This is environment evidence only; it does not mark post-cleanup Figma Desktop import as passed."
    );
  });

  it("records the current zero-state sync UI evidence without overstating Figma Desktop coverage", () => {
    const doc = manualChecklist();
    const browserRun = sectionBlock(doc, "2026-06-09 Browser UI Smoke After Zero-State Sync Cleanup");

    expect(browserRun).toContain(
      "- [x] Confirmed the top chrome does not show a `Pending Sync 0` button when the queue is empty."
    );
    expect(browserRun).toContain(
      "- [x] Confirmed the home panel still shows `0 pending sync items` as local status context."
    );
    expect(browserRun).toContain(
      "- [ ] Re-run Figma Desktop import after the zero-state sync cleanup."
    );
    expect(browserRun).toContain(
      "- [ ] Re-run Figma Web or published-plugin verification after the zero-state sync cleanup."
    );
  });

  it("records the Desktop workflow chrome rerun as scoped Desktop evidence", () => {
    const doc = manualChecklist();
    const desktopRun = sectionBlock(doc, "2026-06-09 Figma Desktop Workflow Chrome Rerun");

    [
      "- [x] Ran `pnpm build`.",
      "- [x] Ran `pnpm test:runtime`.",
      "- [x] Ran `pnpm figma:preflight`.",
      "- [x] Ran `pnpm release:evidence:artifacts`.",
      "- [x] Opened the current FigOps development plugin in Figma Desktop `126.5.5`.",
      "- [x] Confirmed `STEP 1 OF 9`, `Overview`, `Workflow`, `Suggested action`, and `Handoff Home` rendered.",
      "- [x] Confirmed the top chrome does not show a `Pending Sync 0` button when the sync queue is empty.",
      "- [x] Confirmed the home panel still shows `0 pending sync items` as local status context.",
      "- [x] Expanded `How this step works` and confirmed it explains how the user got here and what the screen does.",
      "- [ ] Confirm Figma Web or published-plugin behavior after the zero-state sync cleanup."
    ].forEach((term) => {
      expect(desktopRun).toContain(term);
    });

    expect(desktopRun).toContain(
      "This evidence is scoped to rendered workflow chrome in Figma Desktop"
    );
    expect(desktopRun).not.toContain("clean console");
  });

  it("records the current-package Desktop runtime rerun for import, selected-node codegen, and clientStorage reopen", () => {
    const doc = manualChecklist();
    const desktopRun = sectionBlock(
      doc,
      "2026-06-09 Figma Desktop Current Package Runtime Rerun"
    );

    [
      "- [x] Opened the current FigOps development plugin from `Plugins > Development > FigOps` in Figma Desktop `126.5.5`.",
      "- [x] Confirmed the reopened plugin rendered `FigOps`, `STEP 2 OF 9`, `Connect`, `Settings`, and `Setup wizard`.",
      "- [x] Confirmed saved setup state survived plugin close/reopen with `Choose providers complete` and `Add credentials complete`.",
      "- [x] Confirmed the reopened settings panel still showed `Credentials are stored in Figma clientStorage on this device`.",
      "- [x] Navigated to `Prepare` and confirmed `STEP 4 OF 9`, `Code Generation`, `Generate`, `Analyze selection`, and `Copy` rendered.",
      "- [x] Confirmed `Analyze selection` produced a selected-frame snippet containing `data-figops-constraints` and `data-figops-resizing`.",
      "- [x] Confirmed `Analyze selection` produced `Handoff summary`, `62% ready`, `4 readiness gaps`, `0 token references`, `0 mismatches`, `4 package files`, and `Selection analyzed.`.",
      "- [x] Confirmed `Generate` preserved the selected-frame snippet and reported `Snippet generated.`.",
      "- [ ] Confirm Figma Web or published-plugin behavior.",
      "- [ ] Confirm real Dev Mode codegen behavior.",
      "- [ ] Confirm plugin-data/relaunch behavior.",
      "- [ ] Confirm credentialed provider checks against real customer/sandbox credentials."
    ].forEach((term) => {
      expect(desktopRun).toContain(term);
    });

    expect(desktopRun).toContain("This evidence refreshes the Desktop local-development scope");
    expect(desktopRun).toContain("This evidence does not prove Web/published behavior");
    expect(desktopRun).not.toContain("clean console");
  });

  it("keeps plugin-data and relaunch manual verification steps explicit", () => {
    const doc = manualChecklist();
    const pluginData = sectionBlock(doc, "Plugin Data And Relaunch");

    [
      "- [ ] Link a selected real frame to a provider-backed or sandbox tracked item.",
      "- [ ] Confirm node plugin data can be read back through the plugin as the linked task.",
      "- [ ] Confirm the linked node exposes the `Sync FigOps` relaunch button.",
      "- [ ] Close and reopen the plugin, then confirm the linked task is still detected from node plugin data.",
      "- [ ] Run the `Sync FigOps` relaunch command and confirm the UI receives the relaunch event.",
      "- [ ] Record the provider mode, task id/key, node id, and evidence artifact without secrets."
    ].forEach((term) => {
      expect(pluginData).toContain(term);
    });
  });

  it("keeps the import boot checklist aligned to the productized workflow shell", () => {
    const doc = manualChecklist();
    const importBoot = sectionBlock(doc, "Import and Boot");

    [
      "- [ ] Confirm `Start handoff` renders.",
      "- [ ] Confirm workflow steps render for `Overview`, `Connect`, `Link`, `Prepare`, `Map`, `Generate`, `Sync`, `Verify`, and `Status`.",
      "- [ ] Confirm `Handoff path` exposes the workflow path without release evidence copy.",
      "- [ ] Confirm each workflow stage has one contextual primary action.",
      "- [ ] Confirm the top chrome does not show a `Pending Sync 0` button when the sync queue is empty."
    ].forEach((term) => {
      expect(importBoot).toContain(term);
    });

    expect(importBoot).not.toContain("Settings, Tasks, Code, Compare, and QA tabs");
  });

  it("keeps canvas and codegen checks aligned to Prepare, Generate, Sync, and Verify workflows", () => {
    const doc = manualChecklist();
    const canvasDevMode = sectionBlock(doc, "Canvas and Dev Mode");

    [
      "- [ ] Open `Prepare` and confirm task linking can read the selected frame.",
      "- [ ] Open `Generate` and confirm generated snippets use the Design AST.",
      "- [ ] Confirm Dev Mode codegen renders Razor and TSX snippets.",
      "- [ ] Open `Sync` and confirm grouped differences can be reviewed and persisted.",
      "- [ ] Open `Verify` and confirm a QA decision can be recorded."
    ].forEach((term) => {
      expect(canvasDevMode).toContain(term);
    });

    expect(canvasDevMode).not.toContain("Compare a DOM snapshot in Compare");
  });
});

const sectionBlock = (doc: string, section: string): string => {
  const start = Math.max(doc.indexOf(`### ${section}`), doc.indexOf(`## ${section}`));
  if (start < 0) {
    return "";
  }

  const next = doc.slice(start + 1).search(/\n#{2,3} /);
  const nextIndex = next < 0 ? -1 : start + 1 + next;
  return nextIndex < 0 ? doc.slice(start) : doc.slice(start, nextIndex);
};
