import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Activity, ChevronRight, Save } from "lucide-react";
import {
  type PlatformProviderKind
} from "@core/platform/TrackerProviderKind";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { DeferredDetails } from "@core/ui/DeferredDetails";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import { invalidateFigOpsQueriesForEvent } from "@core/ui/queryInvalidation";
import type {
  AppSettings,
  ConnectionDiagnosticTarget,
  ConnectionDiagnostics
} from "../PublicAPI/contracts";
import {
  ClearCredentialsCommand,
  SaveSettingsCommand,
  SettingsUpdatedEvent,
  ValidateCredentialsQuery
} from "../PublicAPI/messages";
import {
  type AzureDevOpsField,
  type AzureDevOpsServerField,
  type CredentialSection,
  type GenericPlatformProfileField,
  type JiraCloudField,
  type JiraDataCenterField,
  type MessageTone,
  buildSettingsPanelReadModelForUi,
  credentialSectionsForSettings,
  createDefaultSettingsPanelReadModel,
  settingsDraftForSave,
  withAzureCredential,
  withAzureServerCredential,
  withJiraCloudCredential,
  withJiraDataCenterCredential,
  withPlatformProfileCredential
} from "./SettingsPanelModel";
import {
  settingsConnectionDiagnosticsQueryOptions,
  settingsPanelQueryOptions
} from "./settingsQueryOptions";
import {
  canStartSettingsOperation,
  nextSetupStepIndex,
  previousSetupStepIndex,
  settingsPanelOperationState,
  setupStepIndexAfterDiagnosticsRun,
  setupStepIndexAfterProviderChange
} from "./SettingsPanelController";
import {
  buildSetupWizardSteps,
  setupPrimaryActionKindFor
} from "./SettingsSetupWizardModel";

interface SettingsPanelProps {
  readonly bridge: PluginBridgeClient;
}

export const SettingsPanel = ({ bridge }: SettingsPanelProps) => {
  const model = useSettingsPanelModel(bridge);
  const activeSetupStep = model.setupWizardSteps[model.setupStepIndex];
  const activeSetupStepId = activeSetupStep?.id ?? "choose-providers";
  const activeSetupStepLabel = activeSetupStep?.label ?? "Choose providers";
  const activePrimaryAction = setupPrimaryActionFor({
    activeStepId: activeSetupStepId,
    diagnosticsPending: model.isDiagnosticsPending,
    onNext: model.nextSetupStep,
    onRunDiagnostics: model.runDiagnostics,
    onSave: model.save,
    savePending: model.isSavePending
  });
  const primaryAction = model.isSettingsOperationPending ||
    (activeSetupStepId === "choose-providers" && activeSetupStep?.status !== "complete")
    ? { ...activePrimaryAction, disabled: true }
    : activePrimaryAction;

  return (
    <section className="panel">
      <SettingsPanelHeader
        clearCredentialsState={{
          confirmationVisible: model.isClearCredentialsConfirmationVisible,
          disabled: model.isSettingsOperationPending,
          pending: model.isClearCredentialsPending
        }}
        onCancelClearCredentials={model.cancelClearCredentials}
        onClearCredentials={model.requestClearCredentials}
        onConfirmClearCredentials={model.confirmClearCredentials}
      />
      <SetupWizardPanel
        activeStepIndex={model.setupStepIndex}
        disabled={model.isSettingsOperationPending}
        onNext={model.nextSetupStep}
        onPrevious={model.previousSetupStep}
        primaryAction={primaryAction}
        steps={model.setupWizardSteps}
      />
      <fieldset className="settings-fieldset" disabled={model.isSettingsOperationPending}>
        {model.isSettingsHydrating ? (
          <p
            aria-label="Settings loading"
            aria-live="polite"
            className="async-activity"
            role="status"
          >
            Loading saved settings.
          </p>
        ) : (
          <SettingsSetupStepContent
            activeStepId={activeSetupStepId}
            activeStepLabel={activeSetupStepLabel}
            credentialSections={model.credentialSections}
            diagnostics={model.diagnostics}
            diagnosticsTarget={model.diagnosticsTarget}
            onAzureChange={model.updateAzure}
            onAzureServerChange={model.updateAzureServer}
            onDocumentationProviderChange={model.updateDocumentationProvider}
            onFrameworkChange={model.updateFramework}
            onIssueTrackerChange={model.updateIssueTracker}
            onJiraCloudChange={model.updateJiraCloud}
            onJiraDataCenterChange={model.updateJiraDataCenter}
            onPlatformProfileChange={model.updatePlatformProfile}
            onSourceControlChange={model.updateSourceControl}
            onDiagnosticsTargetChange={model.updateDiagnosticsTarget}
            settings={model.settings}
          />
        )}
      </fieldset>
      <DeferredDetails
        className="progressive-details stack"
        data-testid="settings-advanced-details"
        summary="Advanced setup details"
      >
        <fieldset className="settings-fieldset" disabled={model.isSettingsOperationPending}>
          <p className="muted">
            Component dictionary mappings are optional design-system governance settings.
          </p>
          <ComponentMapEditor
            componentMapJson={model.componentMapJson}
            onChange={model.updateComponentMapJson}
          />
        </fieldset>
      </DeferredDetails>
      <SettingsNotice message={model.message} tone={model.messageTone} />
    </section>
  );
};

interface SettingsSetupStepContentProps {
  readonly activeStepId: SetupWizardStepId;
  readonly activeStepLabel: string;
  readonly credentialSections: readonly CredentialSection[];
  readonly diagnostics: ConnectionDiagnostics | null;
  readonly diagnosticsTarget: ConnectionDiagnosticTarget;
  readonly onAzureChange: (key: AzureDevOpsField, value: string) => void;
  readonly onAzureServerChange: (key: AzureDevOpsServerField, value: string) => void;
  readonly onDocumentationProviderChange: (
    value: AppSettings["activeDocumentationProvider"]
  ) => void;
  readonly onFrameworkChange: (value: AppSettings["defaultFramework"]) => void;
  readonly onIssueTrackerChange: (value: AppSettings["activeIssueTracker"]) => void;
  readonly onJiraCloudChange: (key: JiraCloudField, value: string) => void;
  readonly onJiraDataCenterChange: (key: JiraDataCenterField, value: string) => void;
  readonly onPlatformProfileChange: (
    provider: PlatformProviderKind,
    key: GenericPlatformProfileField,
    value: string
  ) => void;
  readonly onSourceControlChange: (value: AppSettings["activeSourceControl"]) => void;
  readonly onDiagnosticsTargetChange: (value: ConnectionDiagnosticTarget) => void;
  readonly settings: AppSettings;
}

const SettingsSetupStepContent = ({
  activeStepId,
  activeStepLabel,
  credentialSections,
  diagnostics,
  diagnosticsTarget,
  onAzureChange,
  onAzureServerChange,
  onDocumentationProviderChange,
  onFrameworkChange,
  onIssueTrackerChange,
  onJiraCloudChange,
  onJiraDataCenterChange,
  onPlatformProfileChange,
  onSourceControlChange,
  onDiagnosticsTargetChange,
  settings
}: SettingsSetupStepContentProps) => (
  <section
    aria-label={`${activeStepLabel} setup`}
    className="settings-group"
    data-testid="active-settings-setup-step"
  >
    {activeStepId === "choose-providers" ? (
      <SettingsSelectors
        onDocumentationProviderChange={onDocumentationProviderChange}
        onIssueTrackerChange={onIssueTrackerChange}
        onSourceControlChange={onSourceControlChange}
        onFrameworkChange={onFrameworkChange}
        settings={settings}
      />
    ) : null}
    {activeStepId === "add-credentials" ? (
      <>
        <SettingsCredentialFields
          credentialSections={credentialSections}
          onAzureChange={onAzureChange}
          onAzureServerChange={onAzureServerChange}
          onJiraCloudChange={onJiraCloudChange}
          onJiraDataCenterChange={onJiraDataCenterChange}
          onPlatformProfileChange={onPlatformProfileChange}
          settings={settings}
        />
        <DiagnosticsTargetSelector
          target={diagnosticsTarget}
          onChange={onDiagnosticsTargetChange}
        />
      </>
    ) : null}
    {activeStepId === "run-diagnostics" ? (
      <>
        <DiagnosticsTargetSelector
          target={diagnosticsTarget}
          onChange={onDiagnosticsTargetChange}
        />
        <ConnectionDiagnosticsPanel diagnostics={diagnostics} />
      </>
    ) : null}
    {activeStepId === "save-settings" ? (
      <p className="notice">
        Save the current provider choices, credentials, and optional component map to Figma
        clientStorage on this device.
      </p>
    ) : null}
  </section>
);

interface SetupPrimaryActionState {
  readonly activeStepId: SetupWizardStepId;
  readonly diagnosticsPending: boolean;
  readonly onNext: () => void;
  readonly onRunDiagnostics: () => void;
  readonly onSave: () => void;
  readonly savePending: boolean;
}

const setupPrimaryActionFor = ({
  activeStepId,
  diagnosticsPending,
  onNext,
  onRunDiagnostics,
  onSave,
  savePending
}: SetupPrimaryActionState): SetupWizardPrimaryAction => {
  const actionKind = setupPrimaryActionKindFor(activeStepId);

  if (actionKind === "diagnostics") {
    return {
      ariaLabel: diagnosticsPending ? "Running diagnostics" : "Run diagnostics",
      busy: diagnosticsPending,
      disabled: diagnosticsPending,
      icon: <Activity size={16} />,
      label: diagnosticsPending ? "Running diagnostics" : "Run diagnostics",
      onClick: onRunDiagnostics,
      title: "Run connection diagnostics"
    };
  }

  if (actionKind === "save") {
    return {
      ariaLabel: savePending ? "Saving" : "Save",
      busy: savePending,
      disabled: savePending,
      icon: <Save size={16} />,
      label: savePending ? "Saving" : "Save",
      onClick: onSave,
      title: "Save settings"
    };
  }

  return {
    ariaLabel: "Next setup step",
    icon: <ChevronRight size={16} />,
    label: "Next",
    onClick: onNext,
    title: "Next setup step"
  };
};

const useSettingsPanelModel = (bridge: PluginBridgeClient) => {
  const queryClient = useQueryClient();
  const [draftSettings, setDraftSettings] = useState<AppSettings | null>(null);
  const [componentMapJsonDraft, setComponentMapJsonDraft] = useState<string | null>(null);
  const [message, setMessage] = useState(
    "Credentials are stored in Figma clientStorage on this device. Use least-privilege tokens and clear credentials on shared machines."
  );
  const [messageTone, setMessageTone] = useState<MessageTone>("status");
  const [diagnosticsTarget, setDiagnosticsTarget] =
    useState<ConnectionDiagnosticTarget>("issueTracker");
  const [setupStepIndex, setSetupStepIndex] = useState(0);
  const [isConfirmingClearCredentials, setIsConfirmingClearCredentials] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isRunningDiagnostics, setIsRunningDiagnostics] = useState(false);
  const saveInFlightRef = useRef(false);
  const diagnosticsInFlightRef = useRef(false);

  const settingsQuery = useQuery(settingsPanelQueryOptions(bridge));
  const settingsReadModel = settingsQuery.data ?? createDefaultSettingsPanelReadModel();
  const settings = draftSettings ?? settingsReadModel.settings;
  const componentMapJson =
    componentMapJsonDraft ??
    (draftSettings
      ? JSON.stringify(settings.componentMap.entries, null, 2)
      : settingsReadModel.componentMapJson);
  const credentialSections = credentialSectionsForSettings(settings);
  const clearDiagnostics = () =>
    queryClient.removeQueries({ queryKey: ["settings", "diagnostics"] });

  const saveSettingsMutation = useMutation({
    mutationFn: async (nextSettings: AppSettings) => {
      const validation = await bridge.send(new ValidateCredentialsQuery(nextSettings));
      if (!validation.valid) {
        return { kind: "invalid" as const, validation };
      }

      const saved = await bridge.send(new SaveSettingsCommand(nextSettings));
      return { kind: "saved" as const, saved, validation };
    },
    onSuccess: (result) => {
      if (result.kind === "invalid") {
        setMessage(result.validation.errors.join(" "));
        setMessageTone("error");
        return;
      }

      queryClient.setQueryData(figOpsQueryKeys.settings.active, result.saved);
      queryClient.setQueryData(
        figOpsQueryKeys.settings.panel,
        buildSettingsPanelReadModelForUi(result.saved)
      );
      invalidateFigOpsQueriesForEvent(queryClient, new SettingsUpdatedEvent(result.saved));
      setDraftSettings(result.saved);
      setComponentMapJsonDraft(JSON.stringify(result.saved.componentMap.entries, null, 2));
      clearDiagnostics();
      setMessage(["Settings saved.", ...result.validation.warnings].join(" "));
      setMessageTone("status");
    }
  });

  const clearCredentialsMutation = useMutation({
    mutationFn: () => bridge.send(new ClearCredentialsCommand()),
    onSuccess: (cleared) => {
      queryClient.setQueryData(figOpsQueryKeys.settings.active, cleared);
      queryClient.setQueryData(figOpsQueryKeys.settings.panel, buildSettingsPanelReadModelForUi(cleared));
      invalidateFigOpsQueriesForEvent(queryClient, new SettingsUpdatedEvent(cleared));
      setDraftSettings(cleared);
      setComponentMapJsonDraft(JSON.stringify(cleared.componentMap.entries, null, 2));
      setIsConfirmingClearCredentials(false);
      clearDiagnostics();
      setMessage("Credentials cleared.");
      setMessageTone("status");
    }
  });
  const diagnosticsQuery = useQuery(
    settingsConnectionDiagnosticsQueryOptions(bridge, settings, diagnosticsTarget)
  );
  const diagnostics = diagnosticsQuery.data ?? null;
  const diagnosticsFeedback = diagnostics ? diagnosticsFeedbackFor(diagnostics) : null;
  const setupWizardSteps = buildSetupWizardSteps(settings, diagnosticsTarget, diagnostics);
  const boundedSetupStepIndex = Math.min(setupStepIndex, setupWizardSteps.length - 1);
  const isSettingsHydrating = settingsQuery.isPlaceholderData;
  const operationState = settingsPanelOperationState({
    clearCredentialsPending: clearCredentialsMutation.isPending,
    diagnosticsRunning: isRunningDiagnostics,
    saveMutationPending: saveSettingsMutation.isPending,
    settingsHydrating: isSettingsHydrating,
    settingsSaving: isSavingSettings
  });

  return {
    settings,
    componentMapJson,
    credentialSections,
    diagnostics,
    diagnosticsTarget,
    setupStepIndex: boundedSetupStepIndex,
    setupWizardSteps,
    isClearCredentialsConfirmationVisible: isConfirmingClearCredentials,
    isClearCredentialsPending: operationState.isClearCredentialsPending,
    isDiagnosticsPending: isRunningDiagnostics,
    isSettingsHydrating,
    isSettingsOperationPending: operationState.isSettingsOperationPending,
    isSavePending: operationState.isSavePending,
    message: diagnosticsFeedback?.message ?? message,
    messageTone: diagnosticsFeedback?.tone ?? messageTone,
    save: () => {
      if (!canStartSettingsOperation(operationState)) {
        return;
      }

      if (saveInFlightRef.current || saveSettingsMutation.isPending) {
        return;
      }

      const draft = settingsDraftForSave(componentMapJson, settings);
      if (!draft.ok) {
        setMessage(draft.message);
        setMessageTone("error");
        return;
      }

      saveInFlightRef.current = true;
      setIsSavingSettings(true);
      saveSettingsMutation.mutate(draft.settings, {
        onSettled: () => {
          saveInFlightRef.current = false;
          setIsSavingSettings(false);
        }
      });
    },
    requestClearCredentials: () => {
      if (!canStartSettingsOperation(operationState)) {
        return;
      }

      setIsConfirmingClearCredentials(true);
    },
    cancelClearCredentials: () => setIsConfirmingClearCredentials(false),
    confirmClearCredentials: () => {
      if (!canStartSettingsOperation(operationState)) {
        return;
      }

      if (clearCredentialsMutation.isPending) {
        return;
      }

      clearCredentialsMutation.mutate();
    },
    nextSetupStep: () => {
      if (!canStartSettingsOperation(operationState)) {
        return;
      }

      if (boundedSetupStepIndex === 0 && setupWizardSteps[0]?.status !== "complete") {
        return;
      }

      setSetupStepIndex((current) => nextSetupStepIndex(current, setupWizardSteps.length));
    },
    previousSetupStep: () => {
      if (!canStartSettingsOperation(operationState)) {
        return;
      }

      setSetupStepIndex(previousSetupStepIndex);
    },
    runDiagnostics: () => {
      if (!canStartSettingsOperation(operationState)) {
        return;
      }

      if (diagnosticsInFlightRef.current || isRunningDiagnostics) {
        return;
      }

      setSetupStepIndex(setupStepIndexAfterDiagnosticsRun());
      diagnosticsInFlightRef.current = true;
      setIsRunningDiagnostics(true);
      clearDiagnostics();
      setMessage("Running diagnostics.");
      setMessageTone("status");
      void diagnosticsQuery.refetch().finally(() => {
        diagnosticsInFlightRef.current = false;
        setIsRunningDiagnostics(false);
      });
    },
    updateIssueTracker: (activeIssueTracker: AppSettings["activeIssueTracker"]) => {
      const sourceControlSelectionConfirmed =
        settings.sourceControlSelectionConfirmed ?? settings.providerSelectionConfigured;
      clearDiagnostics();
      setDiagnosticsTarget("issueTracker");
      setSetupStepIndex(setupStepIndexAfterProviderChange());
      setDraftSettings({
        ...settings,
        providerSelectionConfigured: sourceControlSelectionConfirmed,
        issueTrackerSelectionConfirmed: true,
        sourceControlSelectionConfirmed,
        activeSourceControl: sourceControlSelectionConfirmed ? settings.activeSourceControl : "none",
        activeProvider: activeIssueTracker,
        activeIssueTracker
      });
    },
    updateSourceControl: (activeSourceControl: AppSettings["activeSourceControl"]) => {
      const issueTrackerSelectionConfirmed =
        settings.issueTrackerSelectionConfirmed ?? settings.providerSelectionConfigured;
      clearDiagnostics();
      setDiagnosticsTarget(activeSourceControl === "none" ? "issueTracker" : "sourceControl");
      setSetupStepIndex(setupStepIndexAfterProviderChange());
      setDraftSettings({
        ...settings,
        providerSelectionConfigured: issueTrackerSelectionConfirmed,
        issueTrackerSelectionConfirmed,
        sourceControlSelectionConfirmed: true,
        activeSourceControl
      });
    },
    updateDocumentationProvider: (
      activeDocumentationProvider: AppSettings["activeDocumentationProvider"]
    ) => {
      clearDiagnostics();
      setDiagnosticsTarget("documentation");
      setSetupStepIndex(setupStepIndexAfterProviderChange());
      setDraftSettings({ ...settings, activeDocumentationProvider });
    },
    updateDiagnosticsTarget: (nextTarget: ConnectionDiagnosticTarget) => {
      clearDiagnostics();
      setDiagnosticsTarget(nextTarget);
    },
    updateFramework: (defaultFramework: AppSettings["defaultFramework"]) =>
      setDraftSettings({ ...settings, defaultFramework }),
    updateAzure: (key: AzureDevOpsField, value: string) => {
      clearDiagnostics();
      setDraftSettings(withAzureCredential(settings, key, value));
    },
    updateAzureServer: (key: AzureDevOpsServerField, value: string) => {
      clearDiagnostics();
      setDraftSettings(withAzureServerCredential(settings, key, value));
    },
    updateJiraCloud: (key: JiraCloudField, value: string) => {
      clearDiagnostics();
      setDraftSettings(withJiraCloudCredential(settings, key, value));
    },
    updateJiraDataCenter: (key: JiraDataCenterField, value: string) => {
      clearDiagnostics();
      setDraftSettings(withJiraDataCenterCredential(settings, key, value));
    },
    updatePlatformProfile: (
      provider: PlatformProviderKind,
      key: GenericPlatformProfileField,
      value: string
    ) => {
      clearDiagnostics();
      setDraftSettings(withPlatformProfileCredential(settings, provider, key, value));
    },
    updateComponentMapJson: setComponentMapJsonDraft
  };
};
import {
  DiagnosticsTargetSelector,
  SettingsCredentialFields,
  SettingsPanelHeader,
  SettingsSelectors,
  SetupWizardPanel,
  type SetupWizardPrimaryAction
} from "./SettingsPanelFormSections";
import {
  ComponentMapEditor,
  ConnectionDiagnosticsPanel,
  SettingsNotice
} from "./SettingsPanelDiagnosticsSections";
import type { SetupWizardStepId } from "./SettingsPanelTypes";

const diagnosticsFeedbackFor = (
  diagnostics: ConnectionDiagnostics
): { readonly message: string; readonly tone: MessageTone } => ({
  message: diagnostics.ready
    ? `${diagnostics.providerLabel} diagnostics passed.`
    : `${diagnostics.providerLabel} diagnostics found ${diagnostics.checks.length} setup issue(s).`,
  tone: diagnostics.ready ? "status" : "error"
});
