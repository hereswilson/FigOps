import type {
  AppSettings,
  ConnectionDiagnosticTarget,
  ConnectionDiagnostics
} from "../PublicAPI/contracts";
import type {
  SetupStepStatus,
  SetupWizardStep,
  SetupWizardStepId
} from "./SettingsPanelTypes";

export type SetupPrimaryActionKind = "diagnostics" | "next" | "save";

export const buildSetupWizardSteps = (
  settings: AppSettings,
  diagnosticsTarget: ConnectionDiagnosticTarget,
  diagnostics: ConnectionDiagnostics | null
): readonly SetupWizardStep[] => {
  const hasCredentials = hasTokenForDiagnosticTarget(settings, diagnosticsTarget);
  const diagnosticsStatus: SetupStepStatus = diagnostics
    ? diagnostics.ready
      ? "complete"
      : "needs attention"
    : "pending";

  return [
    {
      description: "Select the issue tracker, source-control provider, documentation target, and codegen framework.",
      id: "choose-providers",
      label: "Choose providers",
      status: settings.providerSelectionConfigured ? "complete" : "needs attention"
    },
    {
      description:
        "Add a least-privilege token plus the provider-specific repository, board, project, or base URL fields.",
      id: "add-credentials",
      label: "Add credentials",
      status: hasCredentials ? "complete" : "needs attention"
    },
    {
      description:
        "Run diagnostics to validate local setup, manifest domains, provider-specific formats, and permission signals.",
      id: "run-diagnostics",
      label: "Run diagnostics",
      status: diagnosticsStatus
    },
    {
      description: "Save the validated settings to Figma clientStorage on this device.",
      id: "save-settings",
      label: "Save settings",
      status: diagnostics?.ready ? "complete" : "pending"
    }
  ];
};

export const setupPrimaryActionKindFor = (
  stepId: SetupWizardStepId
): SetupPrimaryActionKind => {
  if (stepId === "add-credentials" || stepId === "run-diagnostics") {
    return "diagnostics";
  }

  if (stepId === "save-settings") {
    return "save";
  }

  return "next";
};

const hasTokenForDiagnosticTarget = (
  settings: AppSettings,
  target: ConnectionDiagnosticTarget
): boolean => {
  const provider = providerForDiagnosticTarget(settings, target);
  switch (provider) {
    case "azure-devops":
      return Boolean(settings.credentials.azureDevOps?.pat?.trim());
    case "azure-devops-server":
      return Boolean(settings.credentials.azureDevOpsServer?.pat?.trim());
    case "jira-cloud":
      return Boolean(settings.credentials.jiraCloud?.apiToken?.trim());
    case "jira-data-center":
      return Boolean(settings.credentials.jiraDataCenter?.token?.trim());
    case "none":
      return true;
    default:
      return Boolean(settings.credentials.platformProfiles?.[provider]?.token?.trim());
  }
};

const providerForDiagnosticTarget = (
  settings: AppSettings,
  target: ConnectionDiagnosticTarget
) => {
  switch (target) {
    case "issueTracker":
      return settings.activeIssueTracker;
    case "sourceControl":
      return settings.activeSourceControl;
    case "documentation":
      return settings.activeDocumentationProvider;
  }
};
