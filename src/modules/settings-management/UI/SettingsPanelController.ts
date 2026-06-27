export interface SettingsPanelOperationFlags {
  readonly clearCredentialsPending: boolean;
  readonly diagnosticsRunning: boolean;
  readonly saveMutationPending: boolean;
  readonly settingsHydrating: boolean;
  readonly settingsSaving: boolean;
}

export interface SettingsPanelOperationState {
  readonly isClearCredentialsPending: boolean;
  readonly isSavePending: boolean;
  readonly isSettingsOperationPending: boolean;
}

export const settingsPanelOperationState = (
  flags: SettingsPanelOperationFlags
): SettingsPanelOperationState => {
  const isSavePending = flags.settingsSaving || flags.saveMutationPending;
  const isClearCredentialsPending = flags.clearCredentialsPending;

  return {
    isClearCredentialsPending,
    isSavePending,
    isSettingsOperationPending:
      flags.settingsHydrating ||
      isSavePending ||
      flags.diagnosticsRunning ||
      isClearCredentialsPending
  };
};

export const canStartSettingsOperation = (
  state: SettingsPanelOperationState
): boolean => !state.isSettingsOperationPending;

export const nextSetupStepIndex = (currentIndex: number, stepCount: number): number =>
  Math.min(currentIndex + 1, Math.max(stepCount - 1, 0));

export const previousSetupStepIndex = (currentIndex: number): number =>
  Math.max(currentIndex - 1, 0);

export const setupStepIndexAfterProviderChange = (): number => 1;

export const setupStepIndexAfterDiagnosticsRun = (): number => 2;
