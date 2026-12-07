import type { CodegenFramework, ComponentMap } from "@core/codegen/ComponentMap";
import type { ProviderLiveTestMode } from "@core/platform/ProviderApiSamples";
import type {
  ProviderCapabilityChannel,
  ProviderNativePromotion,
  ProviderReleaseEvidenceStatus
} from "@core/platform/ProviderCapabilityEvidence";
import type { GenericPlatformProfile } from "@core/platform/ProviderProfile";
import type {
  DocumentationProviderKind,
  PlatformCapabilityFlags,
  PlatformProviderKind,
  SourceControlProviderKind,
  TrackerProviderKind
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
  readonly issueTrackerSelectionConfirmed?: boolean;
  readonly sourceControlSelectionConfirmed?: boolean;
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

export interface SettingsValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export type ConnectionDiagnosticTarget = "issueTracker" | "sourceControl" | "documentation";
export type ConnectionDiagnosticSeverity = "info" | "warning" | "error";
export type ProviderDiagnosticProbeMode =
  | "plugin-deep"
  | "plugin-basic"
  | "backend-assisted"
  | "not-applicable";
export type RuntimeCapabilityStatus =
  | "available"
  | "not-implemented"
  | "not-configured"
  | "permission-denied"
  | "unknown";

export interface ConnectionDiagnosticCheck {
  readonly code: string;
  readonly label: string;
  readonly severity: ConnectionDiagnosticSeverity;
  readonly message: string;
  readonly fix?: string;
}

export interface RuntimeCapabilityCheck {
  readonly capability: keyof PlatformCapabilityFlags;
  readonly implemented: boolean;
  readonly permitted: boolean | "unknown";
  readonly status: RuntimeCapabilityStatus;
  readonly supportEvidence?: RuntimeCapabilitySupportEvidence;
}

export interface RuntimeCapabilitySupportEvidence {
  readonly channel: ProviderCapabilityChannel;
  readonly label: string;
  readonly liveEvidenceMode: ProviderLiveTestMode;
  readonly nativePromotion: ProviderNativePromotion;
  readonly releaseEvidenceStatus: ProviderReleaseEvidenceStatus;
  readonly notes: readonly string[];
}

export interface ProviderDiagnosticProfile {
  readonly provider: PlatformProviderKind;
  readonly probeMode: ProviderDiagnosticProbeMode;
  readonly pluginChecks: readonly string[];
  readonly requiredScopes: readonly string[];
  readonly backendAssistedChecks: readonly string[];
}

export interface ConnectionDiagnostics {
  readonly provider: PlatformProviderKind;
  readonly providerLabel: string;
  readonly providerDiagnostics: ProviderDiagnosticProfile;
  readonly ready: boolean;
  readonly checks: readonly ConnectionDiagnosticCheck[];
  readonly capabilities: readonly RuntimeCapabilityCheck[];
}

export type CredentialSectionKind =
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
