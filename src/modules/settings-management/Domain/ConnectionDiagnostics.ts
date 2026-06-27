import {
  providerCapabilityEvidence,
  type ProviderCapabilityChannel,
  type ProviderNativePromotion,
  type ProviderReleaseEvidenceStatus
} from "@core/platform/ProviderCapabilityEvidence";
import type { ProviderLiveTestMode } from "@core/platform/ProviderApiSamples";
import {
  platformProviderCatalog,
  type PlatformCapabilityFlags,
  type PlatformProviderKind
} from "@core/platform/TrackerProviderKind";
import { platformSetupGuides } from "@core/platform/PlatformSetupGuide";
import type { GenericPlatformProfile } from "./Settings";
import type { AppSettings } from "./Settings";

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

export interface ManifestNetworkAccess {
  readonly allowedDomains: readonly string[];
}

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

export type RuntimePermissionProbe = Partial<Record<keyof PlatformCapabilityFlags, boolean>>;

export interface ConnectionPermissionProbeRequest {
  readonly provider: PlatformProviderKind;
  readonly settings: AppSettings;
  readonly target: ConnectionDiagnosticTarget;
}

export interface ConnectionPermissionProbeResult {
  readonly permissions: RuntimePermissionProbe;
  readonly checks?: readonly ConnectionDiagnosticCheck[];
}

export interface ConnectionPermissionProbe {
  probe(request: ConnectionPermissionProbeRequest): Promise<ConnectionPermissionProbeResult>;
}

export interface ConnectionDiagnostics {
  readonly provider: PlatformProviderKind;
  readonly providerLabel: string;
  readonly providerDiagnostics: ProviderDiagnosticProfile;
  readonly ready: boolean;
  readonly checks: readonly ConnectionDiagnosticCheck[];
  readonly capabilities: readonly RuntimeCapabilityCheck[];
}

export interface BuildConnectionDiagnosticsRequest {
  readonly extraChecks?: readonly ConnectionDiagnosticCheck[];
  readonly manifest: ManifestNetworkAccess;
  readonly permissionProbe?: RuntimePermissionProbe;
  readonly settings: AppSettings;
  readonly target: ConnectionDiagnosticTarget;
}

const capabilityNames: readonly (keyof PlatformCapabilityFlags)[] = [
  "canReadItems",
  "canWriteComments",
  "canPushDesignSpec",
  "canPushHandoffStatus",
  "canReadPullRequests",
  "canReadCommits",
  "canReadBranches",
  "canLinkBranches",
  "canPublishDocs"
];

const deepPluginProbeProviders = new Set<PlatformProviderKind>([
  "azure-devops",
  "azure-devops-server",
  "github",
  "github-enterprise-cloud",
  "github-enterprise-server",
  "jira-cloud",
  "jira-data-center",
  "linear"
]);

const backendAssistedProbeProviders = new Set<PlatformProviderKind>([
  "jira-align",
  "microsoft-planner",
  "microsoft-project",
  "servicenow-agile"
]);

export const providerDiagnosticProfiles: Record<PlatformProviderKind, ProviderDiagnosticProfile> =
  Object.fromEntries(
    Object.values(platformProviderCatalog).map((metadata) => [
      metadata.kind,
      buildProviderDiagnosticProfile(metadata.kind)
    ])
  ) as Record<PlatformProviderKind, ProviderDiagnosticProfile>;

export const buildConnectionDiagnostics = ({
  extraChecks = [],
  manifest,
  permissionProbe = {},
  settings,
  target
}: BuildConnectionDiagnosticsRequest): ConnectionDiagnostics => {
  const provider = providerForTarget(settings, target);
  const metadata = platformProviderCatalog[provider];
  const profile = profileForProvider(settings, provider);
  const checks = [
    ...credentialChecks(provider, profile),
    ...repositoryFormatChecks(provider, profile),
    ...manifestChecks(provider, profile, manifest),
    ...extraChecks
  ];
  const capabilities = capabilityNames.map((capability) =>
    capabilityStatus(metadata.kind, metadata.implementedCapabilities, permissionProbe, capability)
  );

  return {
    provider,
    providerLabel: metadata.label,
    providerDiagnostics: providerDiagnosticProfiles[provider],
    ready:
      checks.every((check) => check.severity !== "error") &&
      capabilities.every((capability) => capability.status !== "permission-denied"),
    checks,
    capabilities
  };
};

function buildProviderDiagnosticProfile(
  provider: PlatformProviderKind
): ProviderDiagnosticProfile {
  if (provider === "none") {
    return {
      backendAssistedChecks: [],
      pluginChecks: ["No source-control provider is configured, so no external probe is run."],
      probeMode: "not-applicable",
      provider,
      requiredScopes: []
    };
  }

  return {
    backendAssistedChecks: backendAssistedChecksFor(provider),
    pluginChecks: pluginChecksFor(provider),
    probeMode: probeModeFor(provider),
    provider,
    requiredScopes: requiredScopesFor(provider)
  };
}

function probeModeFor(provider: PlatformProviderKind): ProviderDiagnosticProbeMode {
  if (backendAssistedProbeProviders.has(provider)) {
    return "backend-assisted";
  }

  if (deepPluginProbeProviders.has(provider)) {
    return "plugin-deep";
  }

  return "plugin-basic";
}

function pluginChecksFor(provider: PlatformProviderKind): readonly string[] {
  const metadata = platformProviderCatalog[provider];
  const checks = [
    `Validate ${metadata.label} token reachability with a non-mutating provider request when the manifest, VPN, and provider API allow it.`
  ];

  if (deepPluginProbeProviders.has(provider)) {
    checks.push(
      `Map ${metadata.label} permission responses into read, comment, source-control, documentation, and field-write capabilities.`
    );
  }

  if (metadata.deployment !== "cloud" && metadata.deployment !== "enterprise-cloud") {
    checks.push(`Confirm the configured ${metadata.label} base URL is reachable from Figma.`);
  }

  return checks;
}

function requiredScopesFor(provider: PlatformProviderKind): readonly string[] {
  const metadata = platformProviderCatalog[provider];
  const scopes = new Set<string>();

  if (metadata.roles.includes("issueTracker")) {
    scopes.add(`${metadata.family} task or issue read`);
    if (metadata.implementedCapabilities.canWriteComments) {
      scopes.add(`${metadata.family} comment or activity write`);
    }
    if (metadata.implementedCapabilities.canPushDesignSpec) {
      scopes.add(`${metadata.family} design-spec field or attachment write`);
    }
    if (metadata.implementedCapabilities.canPushHandoffStatus) {
      scopes.add(`${metadata.family} status or workflow field write`);
    }
  }

  if (metadata.roles.includes("sourceControl")) {
    scopes.add(`${metadata.family} repository read`);
    if (metadata.implementedCapabilities.canReadPullRequests) {
      scopes.add(`${metadata.family} pull-request or merge-request read`);
    }
    if (metadata.implementedCapabilities.canReadCommits) {
      scopes.add(`${metadata.family} commit read`);
    }
    if (metadata.implementedCapabilities.canReadBranches) {
      scopes.add(`${metadata.family} branch read`);
    }
  }

  if (metadata.roles.includes("documentation")) {
    scopes.add(`${metadata.family} documentation page read`);
    if (metadata.implementedCapabilities.canPublishDocs) {
      scopes.add(`${metadata.family} documentation page create or update`);
    }
  }

  return [...scopes];
}

function backendAssistedChecksFor(provider: PlatformProviderKind): readonly string[] {
  const metadata = platformProviderCatalog[provider];
  const checks = [
    "Safe write probes, tenant policy checks, audit history, and cross-user diagnostic history need backend support."
  ];

  if (backendAssistedProbeProviders.has(provider)) {
    checks.push(
      `${metadata.label} deep scope auditing depends on OAuth/admin consent context that should be brokered by a backend.`
    );
  }

  return checks;
}

const providerForTarget = (
  settings: AppSettings,
  target: ConnectionDiagnosticTarget
): PlatformProviderKind => {
  switch (target) {
    case "issueTracker":
      return settings.activeIssueTracker;
    case "sourceControl":
      return settings.activeSourceControl;
    case "documentation":
      return settings.activeDocumentationProvider;
  }
};

const profileForProvider = (
  settings: AppSettings,
  provider: PlatformProviderKind
): GenericPlatformProfile => {
  if (provider === "azure-devops") {
    return {
      organization: settings.credentials.azureDevOps?.organization,
      project: settings.credentials.azureDevOps?.project,
      repository: settings.credentials.azureDevOps?.repositoryId,
      token: settings.credentials.azureDevOps?.pat
    };
  }

  if (provider === "azure-devops-server") {
    return {
      apiVersion: settings.credentials.azureDevOpsServer?.apiVersion,
      baseUrl: settings.credentials.azureDevOpsServer?.serverUrl,
      organization: settings.credentials.azureDevOpsServer?.collection,
      project: settings.credentials.azureDevOpsServer?.project,
      repository: settings.credentials.azureDevOpsServer?.repositoryId,
      token: settings.credentials.azureDevOpsServer?.pat
    };
  }

  if (provider === "jira-cloud") {
    return {
      baseUrl: settings.credentials.jiraCloud?.siteUrl,
      username: settings.credentials.jiraCloud?.email,
      token: settings.credentials.jiraCloud?.apiToken
    };
  }

  if (provider === "jira-data-center") {
    return {
      baseUrl: settings.credentials.jiraDataCenter?.baseUrl,
      token: settings.credentials.jiraDataCenter?.token
    };
  }

  return settings.credentials.platformProfiles?.[provider] ?? {};
};

const credentialChecks = (
  provider: PlatformProviderKind,
  profile: GenericPlatformProfile
): readonly ConnectionDiagnosticCheck[] => {
  const metadata = platformProviderCatalog[provider];
  const checks: ConnectionDiagnosticCheck[] = [];

  if (provider === "none") {
    return checks;
  }

  if (!nonEmpty(profile.token)) {
    checks.push({
      code: "settings.diagnostics.token_missing",
      label: "Token",
      message: `${metadata.label} needs a token or API key before FigOps can probe it.`,
      severity: "error",
      fix: "Add a least-privilege token with read scopes first, then add write scopes only where needed."
    });
  }

  if (profile.baseUrl && !isHttpUrl(profile.baseUrl)) {
    checks.push({
      code: "settings.diagnostics.base_url_invalid",
      label: "Base URL",
      message: `${metadata.label} base URL is not a valid HTTP(S) URL.`,
      severity: "error",
      fix: "Use a full URL such as https://provider.company.test."
    });
  }

  if (
    (metadata.deployment === "server" ||
      metadata.deployment === "self-managed" ||
      metadata.deployment === "on-premise" ||
      metadata.deployment === "data-center") &&
    !nonEmpty(profile.baseUrl)
  ) {
    checks.push({
      code: "settings.diagnostics.base_url_missing",
      label: "Base URL",
      message: `${metadata.label} needs a base URL for this deployment type.`,
      severity: "error",
      fix: "Enter the enterprise host URL, including protocol."
    });
  }

  if (requiresRepository(provider) && !nonEmpty(profile.repository)) {
    checks.push({
      code: "settings.diagnostics.repository_missing",
      label: "Repository / board",
      message: `${metadata.label} needs a repository, board, table, list, or project identifier.`,
      severity: "warning",
      fix: "Use the provider-specific setup example shown with the credential fields."
    });
  }

  return checks;
};

const manifestChecks = (
  provider: PlatformProviderKind,
  profile: GenericPlatformProfile,
  manifest: ManifestNetworkAccess
): readonly ConnectionDiagnosticCheck[] => {
  const requiredOrigin = requiredProviderOrigin(provider, profile);
  if (!requiredOrigin || manifestAllowsOrigin(manifest.allowedDomains, requiredOrigin)) {
    return [];
  }

  return [
    {
      code: "settings.diagnostics.manifest_domain_missing",
      label: "Manifest domain",
      message: `${platformProviderCatalog[provider].label} is configured for ${requiredOrigin}, but the packaged Figma manifest does not allow that domain.`,
      severity: "error",
      fix: `Add ${requiredOrigin} to networkAccess.allowedDomains before importing the plugin manifest.`
    }
  ];
};

const repositoryFormatChecks = (
  provider: PlatformProviderKind,
  profile: GenericPlatformProfile
): readonly ConnectionDiagnosticCheck[] => {
  if (!nonEmpty(profile.repository)) {
    return [];
  }

  if (
    (provider === "github" ||
      provider === "github-enterprise-cloud" ||
      provider === "github-enterprise-server") &&
    !/^[^/\s]+\/[^/\s]+$/.test(profile.repository ?? "")
  ) {
    return [
      {
        code: "settings.diagnostics.repository_format_invalid",
        label: "Repository format",
        message: `${platformProviderCatalog[provider].label} repository must use owner/repo format.`,
        severity: "error",
        fix: "Use a value like figops/app."
      }
    ];
  }

  if (
    (provider === "bitbucket-cloud" || provider === "bitbucket-data-center") &&
    !/^[^/\s]+\/[^/\s]+$/.test(profile.repository ?? "")
  ) {
    return [
      {
        code: "settings.diagnostics.repository_format_invalid",
        label: "Repository format",
        message: `${platformProviderCatalog[provider].label} repository must use project/repository format.`,
        severity: "error",
        fix: "Use a value like project/repository."
      }
    ];
  }

  return [];
};

const capabilityStatus = (
  provider: PlatformProviderKind,
  implementedCapabilities: PlatformCapabilityFlags,
  permissionProbe: RuntimePermissionProbe,
  capability: keyof PlatformCapabilityFlags
): RuntimeCapabilityCheck => {
  const implemented = implementedCapabilities[capability];
  const probeValue = permissionProbe[capability];
  const supportEvidence = supportEvidenceFor(provider, capability);

  if (!implemented) {
    return {
      capability,
      implemented: false,
      permitted: false,
      status: "not-implemented",
      supportEvidence
    };
  }

  if (probeValue === false) {
    return {
      capability,
      implemented: true,
      permitted: false,
      status: "permission-denied",
      supportEvidence
    };
  }

  if (probeValue === true) {
    return {
      capability,
      implemented: true,
      permitted: true,
      status: "available",
      supportEvidence
    };
  }

  return {
    capability,
    implemented: true,
    permitted: "unknown",
    status: "unknown",
    supportEvidence
  };
};

const supportEvidenceFor = (
  provider: PlatformProviderKind,
  capability: keyof PlatformCapabilityFlags
): RuntimeCapabilitySupportEvidence | undefined => {
  const evidence = providerCapabilityEvidence[provider][capability];
  if (!evidence) {
    return undefined;
  }

  return {
    channel: evidence.channel,
    label: releaseEvidenceLabel(evidence.releaseEvidenceStatus),
    liveEvidenceMode: evidence.liveEvidenceMode,
    nativePromotion: evidence.nativePromotion,
    releaseEvidenceStatus: evidence.releaseEvidenceStatus,
    notes: evidence.notes
  };
};

const releaseEvidenceLabel = (status: ProviderReleaseEvidenceStatus): string => {
  switch (status) {
    case "fixture-backed":
      return "Fixture backed";
    case "public-canary-backed":
      return "Public canary backed";
    case "credentialed-sandbox-required":
      return "Credentialed sandbox required";
    case "customer-evidence-required":
      return "Customer evidence required";
    case "docs-fixture-only":
      return "Docs and fixtures only";
  }
};

const requiredProviderOrigin = (
  provider: PlatformProviderKind,
  profile: GenericPlatformProfile
): string | undefined => {
  const explicitOrigin = originFromUrl(profile.baseUrl);
  if (explicitOrigin) {
    return explicitOrigin;
  }

  return platformSetupGuides[provider].manifestDomain;
};

const manifestAllowsOrigin = (
  allowedDomains: readonly string[],
  requiredOrigin: string
): boolean => allowedDomains.some((pattern) => originMatchesPattern(requiredOrigin, pattern));

const originMatchesPattern = (requiredOrigin: string, pattern: string): boolean => {
  if (pattern === "*") {
    return true;
  }

  const required = parseOrigin(requiredOrigin);
  const allowed = parseOrigin(pattern);
  if (!required || !allowed || required.protocol !== allowed.protocol) {
    return false;
  }

  if (allowed.hostname.startsWith("*.")) {
    const suffix = allowed.hostname.slice(1);
    return required.hostname.endsWith(suffix);
  }

  return required.hostname === allowed.hostname;
};

const parseOrigin = (value: string): URL | null => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

const originFromUrl = (value: string | undefined): string | undefined => {
  if (!value) {
    return undefined;
  }

  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
};

const isHttpUrl = (value: string): boolean => {
  const parsed = parseOrigin(value);
  return parsed?.protocol === "http:" || parsed?.protocol === "https:";
};

const requiresRepository = (provider: PlatformProviderKind): boolean =>
  platformProviderCatalog[provider].roles.includes("issueTracker") ||
  platformProviderCatalog[provider].roles.includes("sourceControl");

const nonEmpty = (value: string | undefined): boolean => Boolean(value?.trim());
