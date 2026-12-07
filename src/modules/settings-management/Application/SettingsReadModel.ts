import type {
  DocumentationProviderKind,
  PlatformProviderKind,
  SourceControlProviderKind,
  TrackerProviderKind
} from "@core/platform/TrackerProviderKind";
import type { AppSettings } from "../Domain/Settings";

type CredentialSectionKind =
  | "azure-devops"
  | "azure-devops-server"
  | "generic-platform"
  | "jira-cloud"
  | "jira-data-center";

export interface CredentialSection {
  readonly kind: CredentialSectionKind;
  readonly provider: PlatformProviderKind;
  readonly role: "documentation" | "issueTracker" | "sourceControl";
}

export interface SettingsPanelReadModel {
  readonly settings: AppSettings;
  readonly componentMapJson: string;
  readonly credentialSections: readonly CredentialSection[];
}

export const buildSettingsPanelReadModel = (settings: AppSettings): SettingsPanelReadModel => ({
  settings,
  componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
  credentialSections: credentialSectionsForSettings(settings)
});

const credentialSectionsForSettings = (
  settings: AppSettings
): readonly CredentialSection[] => {
  const sections: CredentialSection[] = [];
  const pushCredentialSection = (
    provider: PlatformProviderKind,
    role: CredentialSection["role"]
  ) => {
    if (sections.some((section) => section.provider === provider)) {
      return;
    }

    sections.push({
      kind: credentialKindForProvider(provider),
      provider,
      role
    });
  };

  if (settings.issueTrackerSelectionConfirmed ?? settings.providerSelectionConfigured) {
    pushCredentialSection(settings.activeIssueTracker, "issueTracker");
  }

  if (
    (settings.sourceControlSelectionConfirmed ?? settings.providerSelectionConfigured) &&
    settings.activeSourceControl !== "none"
  ) {
    pushCredentialSection(settings.activeSourceControl, "sourceControl");
  }

  pushCredentialSection(settings.activeDocumentationProvider, "documentation");

  return sections;
};

const credentialKindForProvider = (
  provider: DocumentationProviderKind | TrackerProviderKind | SourceControlProviderKind
): CredentialSectionKind => {
  switch (provider) {
    case "azure-devops":
      return "azure-devops";
    case "azure-devops-server":
      return "azure-devops-server";
    case "jira-cloud":
      return "jira-cloud";
    case "jira-data-center":
      return "jira-data-center";
    default:
      return "generic-platform";
  }
};
