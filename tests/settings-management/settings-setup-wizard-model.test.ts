import {
  buildSetupWizardSteps,
  setupPrimaryActionKindFor
} from "@modules/settings-management/UI/SettingsSetupWizardModel";
import { createDefaultSettings } from "@modules/settings-management";
import { describe, expect, it } from "vitest";

describe("settings setup wizard model", () => {
  it("uses stable step ids for behavior and keeps labels as display copy", () => {
    const steps = buildSetupWizardSteps(createDefaultSettings(), "issueTracker", null);

    expect(steps.map((step) => step.id)).toEqual([
      "choose-providers",
      "add-credentials",
      "run-diagnostics",
      "save-settings"
    ]);
    expect(steps.map((step) => step.label)).toEqual([
      "Choose providers",
      "Add credentials",
      "Run diagnostics",
      "Save settings"
    ]);

    expect(setupPrimaryActionKindFor("choose-providers")).toBe("next");
    expect(setupPrimaryActionKindFor("add-credentials")).toBe("diagnostics");
    expect(setupPrimaryActionKindFor("run-diagnostics")).toBe("diagnostics");
    expect(setupPrimaryActionKindFor("save-settings")).toBe("save");
  });

  it("marks credential and diagnostics step status from the selected target", () => {
    const settings = {
      ...createDefaultSettings(),
      activeSourceControl: "none" as const
    };

    expect(buildSetupWizardSteps(settings, "sourceControl", null)[1]).toMatchObject({
      id: "add-credentials",
      status: "complete"
    });

    expect(
      buildSetupWizardSteps(settings, "issueTracker", {
        capabilities: [],
        checks: [{
          code: "missing-scope",
          label: "Missing scope",
          message: "Missing scope.",
          severity: "error"
        }],
        provider: "azure-devops",
        providerDiagnostics: {
          backendAssistedChecks: [],
          pluginChecks: [],
          probeMode: "plugin-basic",
          provider: "azure-devops",
          requiredScopes: []
        },
        providerLabel: "Azure DevOps",
        ready: false
      })[2]
    ).toMatchObject({
      id: "run-diagnostics",
      status: "needs attention"
    });
  });
});
