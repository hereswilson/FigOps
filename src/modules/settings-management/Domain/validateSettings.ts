import type { AppSettings } from "./Settings";
import {
  defaultIssueTrackerProvider,
  defaultSourceControlProvider,
  platformProviderCatalog,
  type PlatformProviderKind,
  type SourceControlProviderKind,
  type TrackerProviderKind
} from "@core/platform/TrackerProviderKind";
import { createGenericProviderProfile } from "@core/platform/ProviderProfile";
import { validateComponentMap } from "./validateComponentMap";

export interface SettingsValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export const validateSettings = (settings: AppSettings): SettingsValidationResult => {
  const errors = [...validateComponentMap(settings.componentMap)];
  const warnings = [
    "Credentials are stored in Figma clientStorage on this device; clear them on shared machines."
  ];
  const activeIssueTracker = settings.activeIssueTracker ?? settings.activeProvider;
  const activeSourceControl = settings.activeSourceControl ?? "none";

  if (!hasConfiguredProviderSelection(settings)) {
    errors.push("Choose an issue tracker and source-control provider before saving settings.");
    return {
      valid: false,
      errors,
      warnings
    };
  }

  validateIssueTrackerCredentials(settings, activeIssueTracker, errors, warnings);
  validateSourceControlCredentials(settings, activeSourceControl, errors, warnings);

  if (
    activeSourceControl !== "none" &&
    activeSourceControl !== activeIssueTracker &&
    !platformProviderCatalog[activeIssueTracker].implementedCapabilities.canReadPullRequests
  ) {
    warnings.push(
      `${platformProviderCatalog[activeIssueTracker].label} will use ${platformProviderCatalog[activeSourceControl].label} for development metadata.`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
};

const hasConfiguredProviderSelection = (settings: AppSettings): boolean => {
  if (
    settings.issueTrackerSelectionConfirmed !== undefined ||
    settings.sourceControlSelectionConfirmed !== undefined
  ) {
    return settings.issueTrackerSelectionConfirmed === true &&
      settings.sourceControlSelectionConfirmed === true;
  }

  return settings.providerSelectionConfigured ||
    settings.activeIssueTracker !== defaultIssueTrackerProvider ||
    settings.activeSourceControl !== defaultSourceControlProvider ||
    Boolean(
      settings.credentials.azureDevOps ||
      settings.credentials.azureDevOpsServer ||
      settings.credentials.jiraCloud ||
      settings.credentials.jiraDataCenter ||
      settings.credentials.platformProfiles
    );
};

const validateIssueTrackerCredentials = (
  settings: AppSettings,
  activeIssueTracker: TrackerProviderKind,
  errors: string[],
  warnings: string[]
) => {
  if (activeIssueTracker === "azure-devops") {
    const profile = settings.credentials.azureDevOps;
    if (!profile?.organization.trim()) errors.push("Azure DevOps organization is required.");
    if (!profile?.project.trim()) errors.push("Azure DevOps project is required.");
    if (!profile?.pat.trim()) errors.push("Azure DevOps PAT is required.");
    if (profile?.pat.trim()) {
      warnings.push(
        "Use an Azure DevOps PAT limited to Work Items read/write and Code read scopes; avoid full-access tokens."
      );
    }
  }

  if (activeIssueTracker === "azure-devops-server") {
    const profile = settings.credentials.azureDevOpsServer;
    if (!profile?.serverUrl.trim()) errors.push("Azure DevOps Server URL is required.");
    if (!profile?.collection.trim()) errors.push("Azure DevOps Server collection is required.");
    if (!profile?.project.trim()) errors.push("Azure DevOps Server project is required.");
    if (!profile?.pat.trim()) errors.push("Azure DevOps Server PAT is required.");
    if (profile?.pat.trim()) {
      warnings.push(
        "Use an Azure DevOps Server PAT limited to Work Items read/write and Code read scopes; avoid full-access tokens."
      );
    }
  }

  if (activeIssueTracker === "jira-cloud") {
    const profile = settings.credentials.jiraCloud;
    if (!profile?.siteUrl.trim()) errors.push("Jira Cloud site URL is required.");
    if (!profile?.email.trim()) errors.push("Jira Cloud email is required.");
    if (!profile?.apiToken.trim()) errors.push("Jira Cloud API token is required.");
    if (profile?.apiToken.trim()) {
      warnings.push(
        "Use a Jira Cloud API token limited to issue read/write access for the target project."
      );
    }
  }

  if (activeIssueTracker === "jira-data-center") {
    const profile = settings.credentials.jiraDataCenter;
    if (!profile?.baseUrl.trim()) errors.push("Jira Data Center base URL is required.");
    if (!profile?.token.trim()) errors.push("Jira Data Center token is required.");
    if (profile?.token.trim()) {
      warnings.push(
        "Use a Jira Data Center token limited to issue read/write access for the target project."
      );
    }
  }

  if (isGenericIssueTracker(activeIssueTracker)) {
    validateGenericPlatformProfile(settings, activeIssueTracker, errors, warnings);
  }
};

const validateSourceControlCredentials = (
  settings: AppSettings,
  activeSourceControl: SourceControlProviderKind,
  errors: string[],
  warnings: string[]
) => {
  if (activeSourceControl === "none") return;

  if (activeSourceControl === "azure-devops") {
    const profile = settings.credentials.azureDevOps;
    if (!profile?.organization.trim()) errors.push("Azure DevOps organization is required.");
    if (!profile?.project.trim()) errors.push("Azure DevOps project is required.");
    if (!profile?.pat.trim()) errors.push("Azure DevOps PAT is required.");
    if (!profile?.repositoryId?.trim()) {
      warnings.push("Azure DevOps source control works best with a repository ID configured.");
    }
    return;
  }

  if (activeSourceControl === "azure-devops-server") {
    const profile = settings.credentials.azureDevOpsServer;
    if (!profile?.serverUrl.trim()) errors.push("Azure DevOps Server URL is required.");
    if (!profile?.collection.trim()) errors.push("Azure DevOps Server collection is required.");
    if (!profile?.project.trim()) errors.push("Azure DevOps Server project is required.");
    if (!profile?.pat.trim()) errors.push("Azure DevOps Server PAT is required.");
    if (!profile?.repositoryId?.trim()) {
      warnings.push("Azure DevOps Server source control works best with a repository ID configured.");
    }
    return;
  }

  validateGenericPlatformProfile(settings, activeSourceControl, errors, warnings);
};

const validateGenericPlatformProfile = (
  settings: AppSettings,
  provider: PlatformProviderKind,
  errors: string[],
  warnings: string[]
) => {
  const metadata = platformProviderCatalog[provider];
  const profile = settings.credentials.platformProfiles?.[provider];
  const profileResult = createGenericProviderProfile(provider, profile);

  if (!profileResult.ok) errors.push(...profileResult.errors);

  if (metadata.roles.includes("sourceControl") && !profile?.repository?.trim()) {
    warnings.push(`${metadata.label} source control works best with a repository configured.`);
  }

  if (profile?.token?.trim()) {
    warnings.push(`Use a least-privilege ${metadata.label} token scoped to the selected workspace.`);
  }
};

const isGenericIssueTracker = (provider: TrackerProviderKind): boolean =>
  !["azure-devops", "azure-devops-server", "jira-cloud", "jira-data-center"].includes(provider);
