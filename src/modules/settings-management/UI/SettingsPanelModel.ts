import type { PlatformProviderKind } from "@core/platform/TrackerProviderKind";
import {
  defaultDocumentationProvider,
  defaultIssueTrackerProvider,
  defaultSourceControlProvider,
  issueTrackerProviderKinds
} from "@core/platform/TrackerProviderKind";
import {
  defaultCodegenFramework,
  codegenFrameworkKinds,
  type CodegenFramework,
  type ComponentMapEntry
} from "@core/codegen/ComponentMap";
import type {
  AppSettings,
  CredentialSection,
  GenericPlatformProfile,
  SettingsPanelReadModel
} from "../PublicAPI/contracts";

export type MessageTone = "status" | "error";
export type AzureDevOpsField = "organization" | "project" | "pat" | "repositoryId";
export type AzureDevOpsServerField =
  | "serverUrl"
  | "collection"
  | "project"
  | "pat"
  | "repositoryId"
  | "apiVersion";
export type JiraCloudField = "siteUrl" | "email" | "apiToken";
export type JiraDataCenterField = "baseUrl" | "token";
export type GenericPlatformProfileField = keyof GenericPlatformProfile;

export type { CredentialSection };

export const createDefaultSettingsPanelReadModel = (): SettingsPanelReadModel =>
  buildSettingsPanelReadModelForUi(createDefaultSettingsForUi());

export const buildSettingsPanelReadModelForUi = (
  settings: Partial<AppSettings> | null | undefined
): SettingsPanelReadModel => ({
  settings: normalizeSettingsForUi(settings),
  componentMapJson: JSON.stringify(normalizeSettingsForUi(settings).componentMap.entries, null, 2),
  credentialSections: credentialSectionsForSettings(normalizeSettingsForUi(settings))
});

const normalizeSettingsForUi = (
  settings: Partial<AppSettings> | null | undefined
): AppSettings => {
  const defaults = createDefaultSettingsForUi();
  const activeIssueTracker =
    settings?.activeIssueTracker ?? settings?.activeProvider ?? defaults.activeIssueTracker;
  const activeSourceControl =
    settings?.activeSourceControl ??
    (activeIssueTracker === "azure-devops" || activeIssueTracker === "azure-devops-server"
      ? activeIssueTracker
      : "none");

  return {
    ...defaults,
    ...settings,
    providerSelectionConfigured: normalizeProviderSelectionConfiguredForUi(settings),
    activeProvider: activeIssueTracker,
    activeIssueTracker,
    activeSourceControl,
    activeDocumentationProvider:
      settings?.activeDocumentationProvider ?? defaults.activeDocumentationProvider,
    credentials: settings?.credentials ?? defaults.credentials,
    componentMap: settings?.componentMap ?? defaults.componentMap,
    fieldMappings: settings?.fieldMappings ?? defaults.fieldMappings,
    qa: settings?.qa ?? defaults.qa
  };
};

const createDefaultSettingsForUi = (): AppSettings => ({
  providerSelectionConfigured: false,
  activeProvider: defaultIssueTrackerProvider,
  activeIssueTracker: defaultIssueTrackerProvider,
  activeSourceControl: defaultSourceControlProvider,
  activeDocumentationProvider: defaultDocumentationProvider,
  credentials: {},
  componentMap: { entries: [] },
  defaultFramework: defaultCodegenFramework,
  fieldMappings: issueTrackerProviderKinds.map((provider) => ({
    provider,
    acceptanceCriteriaField: defaultAcceptanceCriteriaField(provider)
  })),
  qa: {
    allowedOrigins: ["http://localhost:5000", "https://localhost:5001"]
  }
});

const normalizeProviderSelectionConfiguredForUi = (
  settings: Partial<AppSettings> | null | undefined
): boolean => {
  if (
    settings?.issueTrackerSelectionConfirmed !== undefined ||
    settings?.sourceControlSelectionConfirmed !== undefined
  ) {
    return settings.issueTrackerSelectionConfirmed === true &&
      settings.sourceControlSelectionConfirmed === true;
  }

  if (typeof settings?.providerSelectionConfigured === "boolean") {
    return settings.providerSelectionConfigured;
  }

  return Boolean(settings?.activeIssueTracker ?? settings?.activeProvider ?? settings?.activeSourceControl);
};

export const credentialSectionsForSettings = (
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

export type SettingsDraftForSave =
  | {
      readonly ok: true;
      readonly settings: AppSettings;
    }
  | {
      readonly ok: false;
      readonly message: string;
    };

export const settingsDraftForSave = (
  componentMapJson: string,
  settings: AppSettings
): SettingsDraftForSave => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(componentMapJson) as unknown;
  } catch {
    return {
      ok: false,
      message: "Component dictionary map must be valid JSON."
    };
  }

  const componentMap = parseComponentMapEntries(parsed);
  if (!componentMap.ok) {
    return {
      ok: false,
      message: componentMap.message
    };
  }

  return {
    ok: true,
    settings: {
      ...settings,
      componentMap: { entries: componentMap.entries }
    }
  };
};

export const withAzureCredential = (
  settings: AppSettings,
  key: AzureDevOpsField,
  value: string
): AppSettings => ({
  ...settings,
  credentials: {
    ...settings.credentials,
    azureDevOps: {
      organization: settings.credentials.azureDevOps?.organization ?? "",
      project: settings.credentials.azureDevOps?.project ?? "",
      pat: settings.credentials.azureDevOps?.pat ?? "",
      repositoryId: settings.credentials.azureDevOps?.repositoryId,
      [key]: value
    }
  }
});

export const withAzureServerCredential = (
  settings: AppSettings,
  key: AzureDevOpsServerField,
  value: string
): AppSettings => ({
  ...settings,
  credentials: {
    ...settings.credentials,
    azureDevOpsServer: {
      serverUrl: settings.credentials.azureDevOpsServer?.serverUrl ?? "",
      collection: settings.credentials.azureDevOpsServer?.collection ?? "DefaultCollection",
      project: settings.credentials.azureDevOpsServer?.project ?? "",
      pat: settings.credentials.azureDevOpsServer?.pat ?? "",
      repositoryId: settings.credentials.azureDevOpsServer?.repositoryId,
      apiVersion: settings.credentials.azureDevOpsServer?.apiVersion ?? "7.1",
      [key]: value
    }
  }
});

export const withJiraCloudCredential = (
  settings: AppSettings,
  key: JiraCloudField,
  value: string
): AppSettings => ({
  ...settings,
  credentials: {
    ...settings.credentials,
    jiraCloud: {
      siteUrl: settings.credentials.jiraCloud?.siteUrl ?? "",
      email: settings.credentials.jiraCloud?.email ?? "",
      apiToken: settings.credentials.jiraCloud?.apiToken ?? "",
      [key]: value
    }
  }
});

export const withJiraDataCenterCredential = (
  settings: AppSettings,
  key: JiraDataCenterField,
  value: string
): AppSettings => ({
  ...settings,
  credentials: {
    ...settings.credentials,
    jiraDataCenter: {
      baseUrl: settings.credentials.jiraDataCenter?.baseUrl ?? "",
      token: settings.credentials.jiraDataCenter?.token ?? "",
      [key]: value
    }
  }
});

export const withPlatformProfileCredential = (
  settings: AppSettings,
  provider: PlatformProviderKind,
  key: GenericPlatformProfileField,
  value: string
): AppSettings => {
  const currentProfile = settings.credentials.platformProfiles?.[provider] ?? {};
  const nextProfile: GenericPlatformProfile = {
    ...currentProfile,
    [key]: value,
    ...(key === "workspace" ? { organization: value } : {})
  };

  return {
    ...settings,
    credentials: {
      ...settings.credentials,
      platformProfiles: {
        ...settings.credentials.platformProfiles,
        [provider]: nextProfile
      }
    }
  };
};

const credentialKindForProvider = (provider: PlatformProviderKind): CredentialSection["kind"] => {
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

const defaultAcceptanceCriteriaField = (provider: AppSettings["activeIssueTracker"]): string => {
  if (provider === "azure-devops" || provider === "azure-devops-server") {
    return "Microsoft.VSTS.Common.AcceptanceCriteria";
  }

  if (provider === "jira-cloud" || provider === "jira-data-center") {
    return "customfield_acceptanceCriteria";
  }

  return "";
};

const supportedCodegenFrameworks = new Set<CodegenFramework>(codegenFrameworkKinds);

const isCodegenFramework = (value: unknown): value is CodegenFramework =>
  typeof value === "string" && supportedCodegenFrameworks.has(value as CodegenFramework);

const parseComponentMapEntries = (
  parsed: unknown
):
  | {
      readonly ok: true;
      readonly entries: readonly ComponentMapEntry[];
    }
  | {
      readonly ok: false;
      readonly message: string;
    } => {
  if (!Array.isArray(parsed)) {
    return {
      ok: false,
      message: "Component dictionary map must be a JSON array."
    };
  }

  const entries: ComponentMapEntry[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  parsed.forEach((entry, index) => {
    const candidate =
      typeof entry === "object" && entry !== null
        ? (entry as Partial<Record<keyof ComponentMapEntry, unknown>>)
        : {};
    const figmaComponentName = normalizeText(candidate.figmaComponentName);
    const targetComponentName = normalizeText(candidate.targetComponentName);
    const framework = isCodegenFramework(candidate.framework) ? candidate.framework : undefined;
    const imports = normalizeImports(candidate.imports);
    const defaultProps = normalizeDefaultProps(candidate.defaultProps);

    if (!figmaComponentName) {
      errors.push(`Entry ${index + 1} is missing a Figma component name.`);
    }
    if (!targetComponentName) {
      errors.push(`Entry ${index + 1} is missing a target component name.`);
    }

    const key = `${framework ?? "any"}:${figmaComponentName.toLowerCase()}`;
    if (seen.has(key)) {
      errors.push(`Entry ${index + 1} duplicates a previous component mapping.`);
    }
    seen.add(key);
    entries.push({
      figmaComponentName,
      targetComponentName,
      ...(framework ? { framework } : {}),
      ...(imports.length > 0 ? { imports } : {}),
      ...(Object.keys(defaultProps).length > 0 ? { defaultProps } : {})
    });
  });

  return errors.length > 0 ? { ok: false, message: errors.join(" ") } : { ok: true, entries };
};

const normalizeText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const normalizeImports = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.flatMap((item) => {
    const normalized = normalizeText(item);
    return normalized ? [normalized] : [];
  }) : [];

const normalizeDefaultProps = (value: unknown): Record<string, string | number | boolean> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string | number | boolean] =>
        typeof entry[1] === "string" ||
        typeof entry[1] === "number" ||
        typeof entry[1] === "boolean"
    )
  );
};
