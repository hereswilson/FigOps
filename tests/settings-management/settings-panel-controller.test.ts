import {
  canStartSettingsOperation,
  nextSetupStepIndex,
  previousSetupStepIndex,
  settingsPanelOperationState,
  setupStepIndexAfterDiagnosticsRun,
  setupStepIndexAfterProviderChange
} from "@modules/settings-management/UI/SettingsPanelController";
import { describe, expect, it } from "vitest";

describe("settings panel controller", () => {
  it("derives operation pending state from hydration, saves, diagnostics, and credential clearing", () => {
    expect(
      settingsPanelOperationState({
        clearCredentialsPending: false,
        diagnosticsRunning: false,
        saveMutationPending: false,
        settingsHydrating: false,
        settingsSaving: false
      })
    ).toEqual({
      isClearCredentialsPending: false,
      isSavePending: false,
      isSettingsOperationPending: false
    });

    expect(
      settingsPanelOperationState({
        clearCredentialsPending: false,
        diagnosticsRunning: true,
        saveMutationPending: false,
        settingsHydrating: false,
        settingsSaving: false
      }).isSettingsOperationPending
    ).toBe(true);
  });

  it("blocks new settings operations while any operation is pending", () => {
    expect(
      canStartSettingsOperation({
        isClearCredentialsPending: false,
        isSavePending: false,
        isSettingsOperationPending: false
      })
    ).toBe(true);

    expect(
      canStartSettingsOperation({
        isClearCredentialsPending: false,
        isSavePending: true,
        isSettingsOperationPending: true
      })
    ).toBe(false);
  });

  it("keeps setup navigation inside available step bounds", () => {
    expect(nextSetupStepIndex(0, 4)).toBe(1);
    expect(nextSetupStepIndex(3, 4)).toBe(3);
    expect(nextSetupStepIndex(0, 0)).toBe(0);

    expect(previousSetupStepIndex(2)).toBe(1);
    expect(previousSetupStepIndex(0)).toBe(0);
  });

  it("uses explicit steps for provider changes and diagnostics runs", () => {
    expect(setupStepIndexAfterProviderChange()).toBe(0);
    expect(setupStepIndexAfterDiagnosticsRun()).toBe(2);
  });
});
