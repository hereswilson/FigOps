export type SetupStepStatus = "complete" | "needs attention" | "pending";

export type SetupWizardStepId =
  | "choose-providers"
  | "add-credentials"
  | "run-diagnostics"
  | "save-settings";

export interface SetupWizardStep {
  readonly description: string;
  readonly id: SetupWizardStepId;
  readonly label: string;
  readonly status: SetupStepStatus;
}
