
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Trash2, X } from "lucide-react";
import { codegenFrameworkOptions } from "@core/codegen/ComponentMap";
import { platformSetupGuides } from "@core/platform/PlatformSetupGuide";
import {
  documentationProviderKinds,
  documentationProviderLabels,
  issueTrackerProviderKinds,
  platformProviderCatalog,
  sourceControlProviderKinds,
  sourceControlProviderLabels,
  trackerProviderLabels,
  type PlatformProviderKind
} from "@core/platform/TrackerProviderKind";
import type { AppSettings, ConnectionDiagnosticTarget } from "../PublicAPI/contracts";
import type {
  AzureDevOpsField,
  AzureDevOpsServerField,
  CredentialSection,
  GenericPlatformProfileField,
  JiraCloudField,
  JiraDataCenterField
} from "./SettingsPanelModel";
import {
  azureDevOpsCredentialFieldSpecs,
  azureDevOpsServerCredentialFieldSpecs,
  genericPlatformCredentialFieldSpecs,
  jiraCloudCredentialFieldSpecs,
  jiraDataCenterCredentialFieldSpecs,
  type CredentialFieldSpec
} from "./SettingsCredentialFieldSpecs";
import type { SetupWizardStep } from "./SettingsPanelTypes";

interface SettingsPanelHeaderClearCredentialsState {
  readonly disabled?: boolean;
  readonly confirmationVisible: boolean;
  readonly pending: boolean;
}

export const SettingsPanelHeader = ({
  clearCredentialsState,
  onCancelClearCredentials,
  onClearCredentials,
  onConfirmClearCredentials
}: {
  readonly clearCredentialsState: SettingsPanelHeaderClearCredentialsState;
  readonly onCancelClearCredentials: () => void;
  readonly onClearCredentials: () => void;
  readonly onConfirmClearCredentials: () => void;
}) => (
  <div className="panel-header">
    <h2>Connect providers</h2>
    <div className="toolbar">
      {clearCredentialsState.confirmationVisible ? (
        <>
          <button
            aria-label="Confirm clear stored credentials"
            aria-busy={clearCredentialsState.pending}
            className="button-secondary"
            disabled={clearCredentialsState.pending || clearCredentialsState.disabled}
            type="button"
            onClick={onConfirmClearCredentials}
            title="Confirm clear credentials"
          >
            <Trash2 size={16} />
            {clearCredentialsState.pending ? "Clearing" : "Confirm clear"}
          </button>
          <button
            className="button-secondary"
            disabled={clearCredentialsState.pending || clearCredentialsState.disabled}
            type="button"
            onClick={onCancelClearCredentials}
            title="Cancel clear credentials"
          >
            <X size={16} />
            Cancel
          </button>
        </>
      ) : (
        <button
          aria-label="Clear stored credentials"
          className="button-secondary"
          disabled={clearCredentialsState.disabled}
          type="button"
          onClick={onClearCredentials}
          title="Clear credentials"
        >
          <Trash2 size={16} />
          Clear
        </button>
      )}
    </div>
  </div>
);

export interface SetupWizardPrimaryAction {
  readonly ariaLabel: string;
  readonly busy?: boolean;
  readonly disabled?: boolean;
  readonly icon: ReactNode;
  readonly label: string;
  readonly onClick: () => void;
  readonly title: string;
}

export const SetupWizardPanel = ({
  activeStepIndex,
  disabled = false,
  onNext,
  onPrevious,
  primaryAction,
  steps
}: {
  readonly activeStepIndex: number;
  readonly disabled?: boolean;
  readonly onNext: () => void;
  readonly onPrevious: () => void;
  readonly primaryAction: SetupWizardPrimaryAction;
  readonly steps: readonly SetupWizardStep[];
}) => {
  const activeStep = steps[activeStepIndex];

  return (
    <section
      aria-label="Setup wizard"
      aria-describedby="setup-wizard-description"
      className="settings-group setup-wizard"
    >
      <div className="panel-header">
        <div>
          <h3>Setup wizard</h3>
          <p className="muted" id="setup-wizard-description">
            Configure the provider, prove the connection, then save the local Figma settings.
          </p>
        </div>
        <div className="toolbar">
          {activeStepIndex > 0 ? (
            <button
              aria-label="Previous setup step"
              className="button-secondary"
              disabled={disabled}
              onClick={onPrevious}
              title="Previous setup step"
              type="button"
            >
              <ChevronLeft size={16} />
              Back
            </button>
          ) : null}
          <button
            aria-busy={primaryAction.busy}
            aria-label={primaryAction.ariaLabel}
            className="button-primary"
            disabled={disabled || primaryAction.disabled}
            onClick={primaryAction.onClick}
            title={primaryAction.title}
            type="button"
          >
            {primaryAction.icon}
            {primaryAction.label}
          </button>
          {activeStepIndex > 0 && activeStepIndex < steps.length - 1 ? (
            <button
              aria-label="Next setup step"
              className="button-secondary"
              disabled={disabled}
              onClick={onNext}
              title="Next setup step"
              type="button"
            >
              <ChevronRight size={16} />
              Next
            </button>
          ) : null}
        </div>
      </div>
      <ol className="setup-steps">
        {steps.map((step, index) => (
          <li
            aria-current={index === activeStepIndex ? "step" : undefined}
            aria-label={`${index + 1} ${step.label} ${step.status}`}
            className={`setup-step setup-step-${step.status.replace(" ", "-")}`}
            key={step.id}
          >
            <span className="setup-step-number">{index + 1}</span>
            <span>
              <strong>{step.label}</strong>
              <span className="status-badge">{step.status}</span>
            </span>
          </li>
        ))}
      </ol>
      {activeStep ? <p className="notice">{activeStep.description}</p> : null}
    </section>
  );
};

export const SettingsSelectors = ({
  onDocumentationProviderChange,
  onIssueTrackerChange,
  onSourceControlChange,
  onFrameworkChange,
  settings
}: {
  readonly onDocumentationProviderChange: (
    value: AppSettings["activeDocumentationProvider"]
  ) => void;
  readonly onIssueTrackerChange: (value: AppSettings["activeIssueTracker"]) => void;
  readonly onSourceControlChange: (value: AppSettings["activeSourceControl"]) => void;
  readonly onFrameworkChange: (value: AppSettings["defaultFramework"]) => void;
  readonly settings: AppSettings;
}) => (
  <>
    <label>
      Issue Tracker
      <select
        value={(settings.issueTrackerSelectionConfirmed ?? settings.providerSelectionConfigured)
          ? settings.activeIssueTracker : ""}
        onChange={(event) =>
          onIssueTrackerChange(event.target.value as AppSettings["activeIssueTracker"])
        }
      >
        <option value="" disabled>
          Choose issue tracker
        </option>
        {issueTrackerProviderKinds.map((provider) => (
          <option key={provider} value={provider}>
            {trackerProviderLabels[provider]}
          </option>
        ))}
      </select>
    </label>
    <label>
      Source Control
      <select
        value={(settings.sourceControlSelectionConfirmed ?? settings.providerSelectionConfigured)
          ? settings.activeSourceControl : ""}
        onChange={(event) =>
          onSourceControlChange(event.target.value as AppSettings["activeSourceControl"])
        }
      >
        <option value="" disabled>
          Choose source control
        </option>
        {sourceControlProviderKinds.map((provider) => (
          <option key={provider} value={provider}>
            {sourceControlProviderLabels[provider]}
          </option>
        ))}
      </select>
    </label>
    <label>
      Documentation Provider
      <select
        value={settings.activeDocumentationProvider}
        onChange={(event) =>
          onDocumentationProviderChange(
            event.target.value as AppSettings["activeDocumentationProvider"]
          )
        }
      >
        {documentationProviderKinds.map((provider) => (
          <option key={provider} value={provider}>
            {documentationProviderLabels[provider]}
          </option>
        ))}
      </select>
    </label>
    <label>
      Default Codegen Framework
      <select
        value={settings.defaultFramework}
        onChange={(event) => onFrameworkChange(event.target.value as AppSettings["defaultFramework"])}
      >
        {codegenFrameworkOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  </>
);

export const DiagnosticsTargetSelector = ({
  onChange,
  target
}: {
  readonly onChange: (value: ConnectionDiagnosticTarget) => void;
  readonly target: ConnectionDiagnosticTarget;
}) => (
  <label>
    Diagnostic Target
    <select
      value={target}
      onChange={(event) => onChange(event.target.value as ConnectionDiagnosticTarget)}
    >
      <option value="issueTracker">Issue Tracker</option>
      <option value="sourceControl">Source Control</option>
      <option value="documentation">Documentation</option>
    </select>
  </label>
);

export const SettingsCredentialFields = ({
  credentialSections,
  onAzureChange,
  onAzureServerChange,
  onJiraCloudChange,
  onJiraDataCenterChange,
  onPlatformProfileChange,
  settings
}: {
  readonly credentialSections: readonly CredentialSection[];
  readonly onAzureChange: (key: AzureDevOpsField, value: string) => void;
  readonly onAzureServerChange: (key: AzureDevOpsServerField, value: string) => void;
  readonly onJiraCloudChange: (key: JiraCloudField, value: string) => void;
  readonly onJiraDataCenterChange: (key: JiraDataCenterField, value: string) => void;
  readonly onPlatformProfileChange: (
    provider: PlatformProviderKind,
    key: GenericPlatformProfileField,
    value: string
  ) => void;
  readonly settings: AppSettings;
}) => {
  return (
    <>
      {credentialSections.map((section) => (
        <CredentialFields
          key={`${section.role}:${section.provider}`}
          onAzureChange={onAzureChange}
          onAzureServerChange={onAzureServerChange}
          onJiraCloudChange={onJiraCloudChange}
          onJiraDataCenterChange={onJiraDataCenterChange}
          onPlatformProfileChange={onPlatformProfileChange}
          section={section}
          settings={settings}
        />
      ))}
    </>
  );
};

const CredentialFieldList = <TKey extends string>({
  fields,
  onChange,
  valueFor
}: {
  readonly fields: readonly CredentialFieldSpec<TKey>[];
  readonly onChange: (key: TKey, value: string) => void;
  readonly valueFor: (key: TKey) => string;
}) => (
  <div className="field-grid">
    {fields.map((field) => (
      <label key={field.key}>
        {field.label}
        <input
          placeholder={field.placeholder}
          type={field.inputType}
          value={valueFor(field.key)}
          onChange={(event) => onChange(field.key, event.target.value)}
        />
      </label>
    ))}
  </div>
);

const CredentialFields = ({
  onAzureChange,
  onAzureServerChange,
  onJiraCloudChange,
  onJiraDataCenterChange,
  onPlatformProfileChange,
  section,
  settings
}: {
  readonly onAzureChange: (key: AzureDevOpsField, value: string) => void;
  readonly onAzureServerChange: (key: AzureDevOpsServerField, value: string) => void;
  readonly onJiraCloudChange: (key: JiraCloudField, value: string) => void;
  readonly onJiraDataCenterChange: (key: JiraDataCenterField, value: string) => void;
  readonly onPlatformProfileChange: (
    provider: PlatformProviderKind,
    key: GenericPlatformProfileField,
    value: string
  ) => void;
  readonly section: CredentialSection;
  readonly settings: AppSettings;
}) => {
  switch (section.kind) {
    case "azure-devops":
      return <AzureDevOpsCredentials settings={settings} onChange={onAzureChange} />;
    case "azure-devops-server":
      return <AzureDevOpsServerCredentials settings={settings} onChange={onAzureServerChange} />;
    case "jira-cloud":
      return <JiraCloudCredentials settings={settings} onChange={onJiraCloudChange} />;
    case "jira-data-center":
      return <JiraDataCenterCredentials settings={settings} onChange={onJiraDataCenterChange} />;
    case "generic-platform":
      return (
        <GenericPlatformCredentials
          provider={section.provider}
          settings={settings}
          onChange={onPlatformProfileChange}
        />
      );
  }
};

const AzureDevOpsCredentials = ({
  onChange,
  settings
}: {
  readonly onChange: (key: AzureDevOpsField, value: string) => void;
  readonly settings: AppSettings;
}) => (
  <section className="settings-group" aria-label="Azure DevOps credentials">
    <h3>Azure DevOps Cloud</h3>
    <p className="muted">
      Example: organization fabrikam, project Design Systems, repository figops-web.
    </p>
    <CredentialFieldList
      fields={azureDevOpsCredentialFieldSpecs}
      valueFor={(key) => settings.credentials.azureDevOps?.[key] ?? ""}
      onChange={onChange}
    />
  </section>
);

const AzureDevOpsServerCredentials = ({
  onChange,
  settings
}: {
  readonly onChange: (key: AzureDevOpsServerField, value: string) => void;
  readonly settings: AppSettings;
}) => (
  <section className="settings-group" aria-label="Azure DevOps Server credentials">
    <h3>Azure DevOps Server</h3>
    <p className="muted">
      Example: https://ado.contoso.com/tfs, DefaultCollection, Design Systems.
    </p>
    <CredentialFieldList
      fields={azureDevOpsServerCredentialFieldSpecs}
      valueFor={(key) => settings.credentials.azureDevOpsServer?.[key] ?? ""}
      onChange={onChange}
    />
  </section>
);

const JiraCloudCredentials = ({
  onChange,
  settings
}: {
  readonly onChange: (key: JiraCloudField, value: string) => void;
  readonly settings: AppSettings;
}) => (
  <section className="settings-group" aria-label="Jira Cloud credentials">
    <h3>Jira Cloud</h3>
    <p className="muted">Example: https://example.atlassian.net and designer@example.com.</p>
    <CredentialFieldList
      fields={jiraCloudCredentialFieldSpecs}
      valueFor={(key) => settings.credentials.jiraCloud?.[key] ?? ""}
      onChange={onChange}
    />
  </section>
);

const JiraDataCenterCredentials = ({
  onChange,
  settings
}: {
  readonly onChange: (key: JiraDataCenterField, value: string) => void;
  readonly settings: AppSettings;
}) => (
  <section className="settings-group" aria-label="Jira Data Center credentials">
    <h3>Jira Data Center</h3>
    <p className="muted">Example: https://jira.contoso.local.</p>
    <CredentialFieldList
      fields={jiraDataCenterCredentialFieldSpecs}
      valueFor={(key) => settings.credentials.jiraDataCenter?.[key] ?? ""}
      onChange={onChange}
    />
  </section>
);

const GenericPlatformCredentials = ({
  onChange,
  provider,
  settings
}: {
  readonly onChange: (
    provider: PlatformProviderKind,
    key: GenericPlatformProfileField,
    value: string
  ) => void;
  readonly provider: PlatformProviderKind;
  readonly settings: AppSettings;
}) => {
  const profile = settings.credentials.platformProfiles?.[provider] ?? {};
  const metadata = platformProviderCatalog[provider];
  const guide = platformSetupGuides[provider];
  const requiresBaseUrl =
    metadata.deployment === "server" ||
    metadata.deployment === "self-managed" ||
    metadata.deployment === "on-premise" ||
    metadata.deployment === "data-center";
  const fields = genericPlatformCredentialFieldSpecs({
    baseUrlPlaceholder: guide.baseUrlPlaceholder,
    providerLabel: metadata.label,
    repositoryPlaceholder: guide.repositoryPlaceholder,
    requiresBaseUrl
  });

  return (
    <section className="settings-group" aria-label={`${metadata.label} credentials`}>
      <h3>{metadata.label}</h3>
      <p className="muted">
        Example: base URL {guide.baseUrlPlaceholder ?? "not required"}, repository{" "}
        {guide.repositoryPlaceholder}.
      </p>
      {guide.manifestDomain ? (
        <p className="notice">
          Manifest required: add {guide.manifestDomain} to `networkAccess.allowedDomains` in
          the packaged manifest. The plugin UI cannot change this after import.
        </p>
      ) : null}
      {guide.notes.map((note) => (
        <p className="muted" key={note}>
          {note}
        </p>
      ))}
      <CredentialFieldList
        fields={fields}
        valueFor={(key) =>
          key === "workspace"
            ? profile.workspace ?? profile.organization ?? ""
            : String(profile[key] ?? "")
        }
        onChange={(key, value) => onChange(provider, key, value)}
      />
    </section>
  );
};
