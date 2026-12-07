import {
  codegenFrameworkKinds,
  defaultCodegenFramework,
  type CodegenFramework,
  type ComponentMap,
  type ComponentMapEntry,
  type ComponentMapStorybookLink
} from "@core/codegen/ComponentMap";
import type { GenericPlatformProfile } from "@core/platform/ProviderProfile";
import {
  defaultDocumentationProvider,
  defaultIssueTrackerProvider,
  defaultSourceControlProvider,
  documentationProviderKinds,
  type DocumentationProviderKind,
  issueTrackerProviderKinds,
  type PlatformProviderKind,
  sourceControlProviderKinds,
  type SourceControlProviderKind,
  type TrackerProviderKind
} from "@core/platform/TrackerProviderKind";

export type { GenericPlatformProfile } from "@core/platform/ProviderProfile";

export interface AzureDevOpsProfile {
  readonly organization: string;
  readonly project: string;
  readonly pat: string;
  readonly repositoryId?: string;
  readonly team?: string;
}

export interface AzureDevOpsServerProfile {
  readonly serverUrl: string;
  readonly collection: string;
  readonly project: string;
  readonly pat: string;
  readonly repositoryId?: string;
  readonly team?: string;
  readonly apiVersion?: string;
}

export interface JiraCloudProfile {
  readonly siteUrl: string;
  readonly email: string;
  readonly apiToken: string;
}

export interface JiraDataCenterProfile {
  readonly baseUrl: string;
  readonly token: string;
}

export interface TrackerCredentials {
  readonly azureDevOps?: AzureDevOpsProfile;
  readonly azureDevOpsServer?: AzureDevOpsServerProfile;
  readonly jiraCloud?: JiraCloudProfile;
  readonly jiraDataCenter?: JiraDataCenterProfile;
  readonly platformProfiles?: Partial<Record<PlatformProviderKind, GenericPlatformProfile>>;
}

export interface FieldMapping {
  readonly provider: TrackerProviderKind;
  readonly acceptanceCriteriaField?: string;
  readonly handoffStatusField?: string;
  readonly designSpecField?: string;
}

export interface QaSettings {
  readonly allowedOrigins: readonly string[];
  readonly lastStagingUrl?: string;
}

export interface AppSettings {
  readonly providerSelectionConfigured: boolean;
  /** Absent on legacy settings; the shared flag confirms both legacy choices. */
  readonly issueTrackerSelectionConfirmed?: boolean;
  readonly sourceControlSelectionConfirmed?: boolean;
  /**
   * Compatibility alias for the active issue tracker. New code should read
   * activeIssueTracker so source control can be configured independently.
   */
  readonly activeProvider: TrackerProviderKind;
  readonly activeIssueTracker: TrackerProviderKind;
  readonly activeSourceControl: SourceControlProviderKind;
  readonly activeDocumentationProvider: DocumentationProviderKind;
  readonly credentials: TrackerCredentials;
  readonly componentMap: ComponentMap;
  readonly defaultFramework: CodegenFramework;
  readonly fieldMappings: readonly FieldMapping[];
  readonly qa: QaSettings;
}

export const createDefaultSettings = (): AppSettings => ({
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

export const normalizeSettings = (settings: unknown): AppSettings => {
  const defaults = createDefaultSettings();
  if (!isRecord(settings)) {
    return defaults;
  }

  const activeIssueTracker = normalizeIssueTrackerProvider(
    settings.activeIssueTracker ?? settings.activeProvider,
    defaults.activeIssueTracker
  );
  const activeSourceControl =
    normalizeSourceControlProvider(settings.activeSourceControl) ??
    (activeIssueTracker === "azure-devops" || activeIssueTracker === "azure-devops-server"
      ? activeIssueTracker
      : "none");
  const activeDocumentationProvider = normalizeDocumentationProvider(
    settings.activeDocumentationProvider,
    defaults.activeDocumentationProvider
  );
  const providerSelectionConfigured = normalizeProviderSelectionConfigured(settings);

  return {
    ...defaults,
    providerSelectionConfigured,
    ...(settings.issueTrackerSelectionConfirmed !== undefined
      ? { issueTrackerSelectionConfirmed: settings.issueTrackerSelectionConfirmed === true }
      : {}),
    ...(settings.sourceControlSelectionConfirmed !== undefined
      ? { sourceControlSelectionConfirmed: settings.sourceControlSelectionConfirmed === true }
      : {}),
    activeProvider: activeIssueTracker,
    activeIssueTracker,
    activeSourceControl,
    activeDocumentationProvider,
    credentials: normalizeCredentials(settings.credentials),
    componentMap: normalizeComponentMap(settings.componentMap, defaults.componentMap),
    defaultFramework: normalizeCodegenFramework(settings.defaultFramework, defaults.defaultFramework),
    fieldMappings: normalizeFieldMappings(settings.fieldMappings, defaults.fieldMappings),
    qa: normalizeQaSettings(settings.qa, defaults.qa)
  };
};

const normalizeProviderSelectionConfigured = (settings: Record<string, unknown>): boolean => {
  if (
    settings.issueTrackerSelectionConfirmed !== undefined ||
    settings.sourceControlSelectionConfirmed !== undefined
  ) {
    return settings.issueTrackerSelectionConfirmed === true &&
      settings.sourceControlSelectionConfirmed === true;
  }

  if (typeof settings.providerSelectionConfigured === "boolean") {
    return settings.providerSelectionConfigured;
  }

  return (
    isIssueTrackerProvider(settings.activeIssueTracker ?? settings.activeProvider) ||
    isSourceControlProvider(settings.activeSourceControl)
  );
};

const defaultAcceptanceCriteriaField = (provider: TrackerProviderKind): string => {
  if (provider === "azure-devops" || provider === "azure-devops-server") {
    return "Microsoft.VSTS.Common.AcceptanceCriteria";
  }

  if (provider === "jira-cloud" || provider === "jira-data-center") {
    return "customfield_acceptanceCriteria";
  }

  return "";
};

const supportedIssueTrackerProviders = new Set<TrackerProviderKind>(issueTrackerProviderKinds);
const supportedSourceControlProviders = new Set<SourceControlProviderKind>(
  sourceControlProviderKinds
);
const supportedDocumentationProviders = new Set<DocumentationProviderKind>(
  documentationProviderKinds
);
const supportedPlatformProviders = new Set<PlatformProviderKind>([
  ...issueTrackerProviderKinds,
  ...sourceControlProviderKinds,
  ...documentationProviderKinds
]);
const supportedCodegenFrameworks = new Set<CodegenFramework>(codegenFrameworkKinds);

const normalizeIssueTrackerProvider = (
  value: unknown,
  fallback: TrackerProviderKind
): TrackerProviderKind =>
  isIssueTrackerProvider(value) ? value : fallback;

const normalizeSourceControlProvider = (
  value: unknown
): SourceControlProviderKind | undefined =>
  isSourceControlProvider(value) ? value : undefined;

const normalizeDocumentationProvider = (
  value: unknown,
  fallback: DocumentationProviderKind
): DocumentationProviderKind =>
  isDocumentationProvider(value) ? value : fallback;

const normalizeCodegenFramework = (
  value: unknown,
  fallback: CodegenFramework
): CodegenFramework =>
  typeof value === "string" && supportedCodegenFrameworks.has(value as CodegenFramework)
    ? (value as CodegenFramework)
    : fallback;

const normalizeOptionalCodegenFramework = (value: unknown): CodegenFramework | undefined =>
  typeof value === "string" && supportedCodegenFrameworks.has(value as CodegenFramework)
    ? (value as CodegenFramework)
    : undefined;

const normalizeCredentials = (value: unknown): TrackerCredentials => {
  if (!isRecord(value)) {
    return {};
  }

  const azureDevOps = normalizeAzureDevOpsProfile(value.azureDevOps);
  const azureDevOpsServer = normalizeAzureDevOpsServerProfile(value.azureDevOpsServer);
  const jiraCloud = normalizeJiraCloudProfile(value.jiraCloud);
  const jiraDataCenter = normalizeJiraDataCenterProfile(value.jiraDataCenter);
  const platformProfiles = normalizePlatformProfiles(value.platformProfiles);

  return {
    ...(azureDevOps ? { azureDevOps } : {}),
    ...(azureDevOpsServer ? { azureDevOpsServer } : {}),
    ...(jiraCloud ? { jiraCloud } : {}),
    ...(jiraDataCenter ? { jiraDataCenter } : {}),
    ...(platformProfiles ? { platformProfiles } : {})
  };
};

const normalizeAzureDevOpsProfile = (value: unknown): AzureDevOpsProfile | undefined => {
  if (!hasAnyStringField(value, ["organization", "project", "pat", "repositoryId", "team"])) {
    return undefined;
  }

  const candidate = value as Record<string, unknown>;
  const repositoryId = optionalString(candidate.repositoryId);
  const team = optionalString(candidate.team);

  return {
    organization: stringOrEmpty(candidate.organization),
    project: stringOrEmpty(candidate.project),
    pat: stringOrEmpty(candidate.pat),
    ...(repositoryId !== undefined ? { repositoryId } : {}),
    ...(team !== undefined ? { team } : {})
  };
};

const normalizeAzureDevOpsServerProfile = (
  value: unknown
): AzureDevOpsServerProfile | undefined => {
  if (
    !hasAnyStringField(value, [
      "serverUrl",
      "collection",
      "project",
      "pat",
      "repositoryId",
      "team",
      "apiVersion"
    ])
  ) {
    return undefined;
  }

  const candidate = value as Record<string, unknown>;
  const repositoryId = optionalString(candidate.repositoryId);
  const team = optionalString(candidate.team);
  const apiVersion = optionalString(candidate.apiVersion);

  return {
    serverUrl: stringOrEmpty(candidate.serverUrl),
    collection: stringOrEmpty(candidate.collection),
    project: stringOrEmpty(candidate.project),
    pat: stringOrEmpty(candidate.pat),
    ...(repositoryId !== undefined ? { repositoryId } : {}),
    ...(team !== undefined ? { team } : {}),
    ...(apiVersion !== undefined ? { apiVersion } : {})
  };
};

const normalizeJiraCloudProfile = (value: unknown): JiraCloudProfile | undefined => {
  if (!hasAnyStringField(value, ["siteUrl", "email", "apiToken"])) {
    return undefined;
  }

  const candidate = value as Record<string, unknown>;
  return {
    siteUrl: stringOrEmpty(candidate.siteUrl),
    email: stringOrEmpty(candidate.email),
    apiToken: stringOrEmpty(candidate.apiToken)
  };
};

const normalizeJiraDataCenterProfile = (value: unknown): JiraDataCenterProfile | undefined => {
  if (!hasAnyStringField(value, ["baseUrl", "token"])) {
    return undefined;
  }

  const candidate = value as Record<string, unknown>;
  return {
    baseUrl: stringOrEmpty(candidate.baseUrl),
    token: stringOrEmpty(candidate.token)
  };
};

const normalizePlatformProfiles = (
  value: unknown
): Partial<Record<PlatformProviderKind, GenericPlatformProfile>> | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }

  const profiles: Partial<Record<PlatformProviderKind, GenericPlatformProfile>> = {};
  Object.entries(value).forEach(([provider, profile]) => {
    if (!isPlatformProvider(provider)) {
      return;
    }

    const normalized = normalizeGenericPlatformProfile(profile);
    if (normalized) {
      profiles[provider] = normalized;
    }
  });

  return Object.keys(profiles).length > 0 ? profiles : undefined;
};

const genericPlatformProfileFields = [
  "baseUrl",
  "organization",
  "workspace",
  "project",
  "repository",
  "username",
  "token",
  "apiVersion"
] as const satisfies readonly (keyof GenericPlatformProfile)[];

const normalizeGenericPlatformProfile = (
  value: unknown
): GenericPlatformProfile | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }

  const profile = Object.fromEntries(
    genericPlatformProfileFields.flatMap((field) => {
      const normalized = optionalString(value[field]);
      return normalized === undefined ? [] : [[field, normalized]];
    })
  ) as GenericPlatformProfile;

  return Object.keys(profile).length > 0 ? profile : undefined;
};

const normalizeComponentMap = (value: unknown, fallback: ComponentMap): ComponentMap => {
  if (!isRecord(value) || !Array.isArray(value.entries)) {
    return fallback;
  }

  const entries: ComponentMapEntry[] = [];
  const seen = new Set<string>();
  for (const rawEntry of value.entries) {
    const entry = normalizeComponentMapEntry(rawEntry);
    if (!entry) {
      return fallback;
    }

    const key = `${entry.framework ?? "any"}:${entry.figmaComponentName.toLowerCase()}`;
    if (seen.has(key)) {
      return fallback;
    }

    seen.add(key);
    entries.push(entry);
  }

  return { entries };
};

const normalizeComponentMapEntry = (value: unknown): ComponentMapEntry | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }

  const figmaComponentName = nonEmptyString(value.figmaComponentName);
  const targetComponentName = nonEmptyString(value.targetComponentName);
  if (!figmaComponentName || !targetComponentName) {
    return undefined;
  }

  const framework = normalizeOptionalCodegenFramework(value.framework);
  const defaultProps = normalizePrimitiveRecord(value.defaultProps);
  const imports = normalizeStringArray(value.imports);
  const storybookLinks = normalizeStorybookLinks(value.storybookLinks);

  return {
    figmaComponentName,
    targetComponentName,
    ...(framework ? { framework } : {}),
    ...(defaultProps ? { defaultProps } : {}),
    ...(imports ? { imports } : {}),
    ...(storybookLinks ? { storybookLinks } : {})
  };
};

const normalizeStorybookLinks = (
  value: unknown
): readonly ComponentMapStorybookLink[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const links = value.flatMap((item): ComponentMapStorybookLink[] => {
    if (!isRecord(item)) {
      return [];
    }

    const storyId = nonEmptyString(item.storyId);
    const storyUrl = nonEmptyString(item.storyUrl);
    if (!storyId || !storyUrl) {
      return [];
    }

    const variant = normalizeStorybookVariant(item.variant);
    const args = normalizePrimitiveRecord(item.args);

    return [
      {
        storyId,
        storyUrl,
        ...(variant ? { variant } : {}),
        ...(args ? { args } : {})
      }
    ];
  });

  return links.length > 0 ? links : undefined;
};

const normalizeStorybookVariant = (
  value: unknown
): ComponentMapStorybookLink["variant"] | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }

  const name = nonEmptyString(value.name);
  if (!name || !isPrimitivePropValue(value.value)) {
    return undefined;
  }

  return {
    name,
    value: value.value
  };
};

const normalizeFieldMappings = (
  value: unknown,
  fallback: readonly FieldMapping[]
): readonly FieldMapping[] => {
  if (!Array.isArray(value)) {
    return fallback;
  }

  return value.flatMap((item): FieldMapping[] => {
    if (!isRecord(item) || !isIssueTrackerProvider(item.provider)) {
      return [];
    }

    const acceptanceCriteriaField = optionalString(item.acceptanceCriteriaField);
    const handoffStatusField = optionalString(item.handoffStatusField);
    const designSpecField = optionalString(item.designSpecField);

    return [
      {
        provider: item.provider,
        ...(acceptanceCriteriaField !== undefined ? { acceptanceCriteriaField } : {}),
        ...(handoffStatusField !== undefined ? { handoffStatusField } : {}),
        ...(designSpecField !== undefined ? { designSpecField } : {})
      }
    ];
  });
};

const normalizeQaSettings = (value: unknown, fallback: QaSettings): QaSettings => {
  if (!isRecord(value) || !Array.isArray(value.allowedOrigins)) {
    return fallback;
  }

  const allowedOrigins = value.allowedOrigins.filter((origin): origin is string =>
    typeof origin === "string"
  );
  const lastStagingUrl = optionalString(value.lastStagingUrl);

  return {
    allowedOrigins,
    ...(lastStagingUrl !== undefined ? { lastStagingUrl } : {})
  };
};

const isIssueTrackerProvider = (value: unknown): value is TrackerProviderKind =>
  typeof value === "string" && supportedIssueTrackerProviders.has(value as TrackerProviderKind);

const isSourceControlProvider = (value: unknown): value is SourceControlProviderKind =>
  typeof value === "string" &&
  supportedSourceControlProviders.has(value as SourceControlProviderKind);

const isDocumentationProvider = (value: unknown): value is DocumentationProviderKind =>
  typeof value === "string" &&
  supportedDocumentationProviders.has(value as DocumentationProviderKind);

const isPlatformProvider = (value: unknown): value is PlatformProviderKind =>
  typeof value === "string" && supportedPlatformProviders.has(value as PlatformProviderKind);

const hasAnyStringField = (value: unknown, fields: readonly string[]): value is Record<string, unknown> =>
  isRecord(value) && fields.some((field) => typeof value[field] === "string");

const stringOrEmpty = (value: unknown): string => (typeof value === "string" ? value : "");

const optionalString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const nonEmptyString = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const normalizeStringArray = (value: unknown): readonly string[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const items = value.filter((item): item is string => typeof item === "string");
  return items.length > 0 ? items : undefined;
};

const normalizePrimitiveRecord = (
  value: unknown
): Record<string, string | number | boolean> | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }

  const entries = Object.entries(value).filter(
    (entry): entry is [string, string | number | boolean] => isPrimitivePropValue(entry[1])
  );

  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

const isPrimitivePropValue = (value: unknown): value is string | number | boolean =>
  typeof value === "string" || typeof value === "number" || typeof value === "boolean";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
