import { hasNativeCapabilityEvidence } from "./ProviderCapabilityEvidence";

export type TrackerProviderKind =
  | "azure-devops"
  | "azure-devops-server"
  | "jira-cloud"
  | "jira-data-center"
  | "github"
  | "github-enterprise-cloud"
  | "github-enterprise-server"
  | "gitlab"
  | "gitlab-self-managed"
  | "bitbucket-cloud"
  | "bitbucket-data-center"
  | "monday"
  | "monday-dev"
  | "linear"
  | "asana"
  | "trello"
  | "clickup"
  | "notion"
  | "wrike"
  | "basecamp"
  | "zenhub"
  | "shortcut"
  | "height"
  | "youtrack-cloud"
  | "youtrack-server"
  | "productboard"
  | "aha-roadmaps"
  | "servicenow-agile"
  | "jira-align"
  | "rally"
  | "targetprocess-cloud"
  | "targetprocess-on-premise"
  | "microsoft-planner"
  | "microsoft-project"
  | "airtable"
  | "smartsheet"
  | "coda";

export type SourceControlProviderKind =
  | "none"
  | "azure-devops"
  | "azure-devops-server"
  | "github"
  | "github-enterprise-cloud"
  | "github-enterprise-server"
  | "gitlab"
  | "gitlab-self-managed"
  | "bitbucket-cloud"
  | "bitbucket-data-center";

export type DocumentationProviderKind = "confluence" | "notion" | "coda";

export type PlatformProviderKind =
  | TrackerProviderKind
  | SourceControlProviderKind
  | DocumentationProviderKind;

export const defaultIssueTrackerProvider = "azure-devops" as const satisfies TrackerProviderKind;
export const defaultSourceControlProvider = "azure-devops" as const satisfies SourceControlProviderKind;
export const defaultDocumentationProvider = "confluence" as const satisfies DocumentationProviderKind;

export type PlatformRole = "issueTracker" | "sourceControl" | "documentation";
export type PlatformDeployment =
  | "cloud"
  | "enterprise-cloud"
  | "server"
  | "self-managed"
  | "data-center"
  | "on-premise"
  | "workspace";

export type PlatformIntegrationDepth =
  | "none"
  | "basic-live"
  | "collaborative-live"
  | "deep-native-plugin";

export const platformIntegrationDepthRank: Record<PlatformIntegrationDepth, number> = {
  none: 0,
  "basic-live": 1,
  "collaborative-live": 2,
  "deep-native-plugin": 3
};

export interface PlatformCapabilityFlags {
  readonly canReadItems: boolean;
  readonly canWriteComments: boolean;
  readonly canPushDesignSpec: boolean;
  readonly canPushHandoffStatus: boolean;
  readonly canReadPullRequests: boolean;
  readonly canReadCommits: boolean;
  readonly canReadBranches: boolean;
  readonly canLinkBranches: boolean;
  readonly canPublishDocs: boolean;
}

export interface PlatformNativeMetadataFlags {
  readonly issueTracker: boolean;
  readonly sourceControl: boolean;
  readonly documentation: boolean;
}

export interface PlatformProviderMetadata {
  readonly kind: PlatformProviderKind;
  readonly label: string;
  readonly family: string;
  readonly deployment: PlatformDeployment;
  readonly roles: readonly PlatformRole[];
  /**
   * Compatibility alias for the platform's theoretical API capabilities.
   * New code should prefer platformCapabilities or implementedCapabilities.
   */
  readonly capabilities: PlatformCapabilityFlags;
  readonly platformCapabilities: PlatformCapabilityFlags;
  readonly implementedCapabilities: PlatformCapabilityFlags;
  readonly implementedNativeMetadata: PlatformNativeMetadataFlags;
  readonly implementedDepth: PlatformIntegrationDepth;
  readonly backendFreeTargetDepth: PlatformIntegrationDepth;
  readonly nativeCapabilityGaps: readonly string[];
}

type PlatformProviderCatalogEntry = Omit<
  PlatformProviderMetadata,
  | "platformCapabilities"
  | "implementedCapabilities"
  | "implementedNativeMetadata"
  | "implementedDepth"
  | "backendFreeTargetDepth"
  | "nativeCapabilityGaps"
> & {
  readonly backendFreeTargetDepth?: PlatformIntegrationDepth;
  readonly implementedCapabilities?: PlatformCapabilityFlags;
  readonly implementedNativeMetadata?: PlatformNativeMetadataFlags;
  readonly nativeCapabilityGaps?: readonly string[];
};

const baseCapabilities = (
  overrides: Partial<PlatformCapabilityFlags> = {}
): PlatformCapabilityFlags => ({
  canReadItems: false,
  canWriteComments: false,
  canPushDesignSpec: false,
  canPushHandoffStatus: false,
  canReadPullRequests: false,
  canReadCommits: false,
  canReadBranches: false,
  canLinkBranches: false,
  canPublishDocs: false,
  ...overrides
});

const issueCapabilities = (overrides: Partial<PlatformCapabilityFlags> = {}) =>
  baseCapabilities({
    canReadItems: true,
    canWriteComments: true,
    canPushDesignSpec: true,
    canPushHandoffStatus: true,
    ...overrides
  });

const allInOneCapabilities = () =>
  issueCapabilities({
    canReadPullRequests: true,
    canReadCommits: true,
    canReadBranches: true,
    canLinkBranches: true
  });

const sourceControlCapabilities = () =>
  baseCapabilities({
    canReadPullRequests: true,
    canReadCommits: true,
    canReadBranches: true,
    canLinkBranches: true
  });

const issueAndSourceControlReadCapabilities = (
  overrides: Partial<PlatformCapabilityFlags> = {}
) =>
  baseCapabilities({
    canReadItems: true,
    canWriteComments: true,
    canPushDesignSpec: true,
    canPushHandoffStatus: true,
    canReadPullRequests: true,
    canReadCommits: true,
    canReadBranches: true,
    canLinkBranches: true,
    ...overrides
  });

const commentBackedIssueCapabilities = (
  overrides: Partial<PlatformCapabilityFlags> = {}
) =>
  baseCapabilities({
    canReadItems: true,
    canWriteComments: true,
    canPushDesignSpec: true,
    ...overrides
  });

const integrationDepthFor = (
  capabilities: PlatformCapabilityFlags
): PlatformIntegrationDepth => {
  const hasAnyCapability = Object.values(capabilities).some(Boolean);
  if (!hasAnyCapability) {
    return "none";
  }

  const hasCollaborativeCapability =
    capabilities.canWriteComments ||
    capabilities.canPushDesignSpec ||
    capabilities.canPushHandoffStatus ||
    capabilities.canReadPullRequests ||
    capabilities.canReadCommits ||
    capabilities.canReadBranches ||
    capabilities.canLinkBranches ||
    capabilities.canPublishDocs;

  return hasCollaborativeCapability ? "collaborative-live" : "basic-live";
};

const backendFreeTargetDepthFor = (
  metadata: PlatformProviderCatalogEntry
): PlatformIntegrationDepth => metadata.kind === "none" ? "none" : "deep-native-plugin";

const nativeCapabilityGapsFor = (
  metadata: PlatformProviderCatalogEntry,
  implementedCapabilities: PlatformCapabilityFlags,
  implementedNativeMetadata: PlatformNativeMetadataFlags,
  backendFreeTargetDepth: PlatformIntegrationDepth
): readonly string[] => {
  if (backendFreeTargetDepth === "none") {
    return [];
  }

  const gaps = new Set<string>();

  if (metadata.roles.includes("issueTracker")) {
    if (
      metadata.capabilities.canReadItems &&
      (!implementedCapabilities.canReadItems ||
        !hasNativeCapabilityEvidence(metadata.kind, "canReadItems"))
    ) {
      gaps.add("Live native item reads and sprint/iteration coverage.");
    }
    if (
      metadata.capabilities.canWriteComments &&
      (!implementedCapabilities.canWriteComments ||
        !hasNativeCapabilityEvidence(metadata.kind, "canWriteComments"))
    ) {
      gaps.add("Native comment, discussion, or activity writes.");
    }
    if (
      metadata.capabilities.canPushDesignSpec &&
      (!implementedCapabilities.canPushDesignSpec ||
        !hasNativeCapabilityEvidence(metadata.kind, "canPushDesignSpec"))
    ) {
      gaps.add("Native design-spec or attachment push.");
    }
    if (
      metadata.capabilities.canPushHandoffStatus &&
      (!implementedCapabilities.canPushHandoffStatus ||
        !hasNativeCapabilityEvidence(metadata.kind, "canPushHandoffStatus"))
    ) {
      gaps.add("Native handoff/status field updates.");
    }
    if (!implementedNativeMetadata.issueTracker) {
      gaps.add("Provider-specific native fields, workflow states, hierarchy, and custom metadata.");
    }
  }

  if (metadata.roles.includes("sourceControl")) {
    if (
      !implementedCapabilities.canReadPullRequests ||
      !hasNativeCapabilityEvidence(metadata.kind, "canReadPullRequests") ||
      !implementedCapabilities.canReadCommits ||
      !hasNativeCapabilityEvidence(metadata.kind, "canReadCommits") ||
      !implementedCapabilities.canReadBranches ||
      !hasNativeCapabilityEvidence(metadata.kind, "canReadBranches") ||
      !implementedCapabilities.canLinkBranches ||
      !hasNativeCapabilityEvidence(metadata.kind, "canLinkBranches")
    ) {
      gaps.add("Native PR/MR, commit, branch, and branch-link metadata.");
    }
    if (!implementedNativeMetadata.sourceControl) {
      gaps.add("Provider-specific review checks, branch policies, build status, and code-owner metadata.");
    }
  }

  if (metadata.roles.includes("documentation")) {
    if (
      metadata.capabilities.canPublishDocs &&
      (!implementedCapabilities.canPublishDocs ||
        !hasNativeCapabilityEvidence(metadata.kind, "canPublishDocs"))
    ) {
      gaps.add("Native documentation page create/update publishing.");
    }
    if (!implementedNativeMetadata.documentation) {
      gaps.add("Native documentation hierarchy, search, attachments, and version history.");
    }
  }

  return [...gaps];
};

const nativeMetadata = (
  overrides: Partial<PlatformNativeMetadataFlags> = {}
): PlatformNativeMetadataFlags => ({
  issueTracker: false,
  sourceControl: false,
  documentation: false,
  ...overrides
});

const inferredNativeMetadataFor = (
  metadata: PlatformProviderCatalogEntry,
  implementedCapabilities: PlatformCapabilityFlags
): PlatformNativeMetadataFlags =>
  nativeMetadata({
    issueTracker:
      metadata.roles.includes("issueTracker") && implementedCapabilities.canReadItems
  });

const depthWithNativeGaps = (
  implementedDepth: PlatformIntegrationDepth,
  backendFreeTargetDepth: PlatformIntegrationDepth,
  nativeCapabilityGaps: readonly string[]
): PlatformIntegrationDepth =>
  nativeCapabilityGaps.length === 0 &&
  platformIntegrationDepthRank[implementedDepth] <
    platformIntegrationDepthRank[backendFreeTargetDepth]
    ? backendFreeTargetDepth
    : implementedDepth;

export const issueTrackerProviderKinds = [
  "azure-devops",
  "azure-devops-server",
  "jira-cloud",
  "jira-data-center",
  "github",
  "github-enterprise-cloud",
  "github-enterprise-server",
  "gitlab",
  "gitlab-self-managed",
  "bitbucket-cloud",
  "monday",
  "monday-dev",
  "linear",
  "asana",
  "trello",
  "clickup",
  "notion",
  "wrike",
  "basecamp",
  "zenhub",
  "shortcut",
  "height",
  "youtrack-cloud",
  "youtrack-server",
  "productboard",
  "aha-roadmaps",
  "servicenow-agile",
  "jira-align",
  "rally",
  "targetprocess-cloud",
  "targetprocess-on-premise",
  "microsoft-planner",
  "microsoft-project",
  "airtable",
  "smartsheet",
  "coda"
] as const satisfies readonly TrackerProviderKind[];

export const sourceControlProviderKinds = [
  "none",
  "azure-devops",
  "azure-devops-server",
  "github",
  "github-enterprise-cloud",
  "github-enterprise-server",
  "gitlab",
  "gitlab-self-managed",
  "bitbucket-cloud",
  "bitbucket-data-center"
] as const satisfies readonly SourceControlProviderKind[];

export const documentationProviderKinds = [
  "confluence",
  "notion",
  "coda"
] as const satisfies readonly DocumentationProviderKind[];

const platformProviderCatalogEntries: Record<PlatformProviderKind, PlatformProviderCatalogEntry> = {
  "azure-devops": {
    kind: "azure-devops",
    label: "Azure DevOps",
    family: "Azure DevOps",
    deployment: "cloud",
    roles: ["issueTracker", "sourceControl"],
    capabilities: allInOneCapabilities(),
    implementedCapabilities: allInOneCapabilities()
  },
  "azure-devops-server": {
    kind: "azure-devops-server",
    label: "Azure DevOps Server",
    family: "Azure DevOps",
    deployment: "server",
    roles: ["issueTracker", "sourceControl"],
    capabilities: allInOneCapabilities(),
    implementedCapabilities: allInOneCapabilities()
  },
  "jira-cloud": {
    kind: "jira-cloud",
    label: "Jira Cloud",
    family: "Jira",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: issueCapabilities()
  },
  "jira-data-center": {
    kind: "jira-data-center",
    label: "Jira Data Center",
    family: "Jira",
    deployment: "data-center",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: issueCapabilities()
  },
  github: {
    kind: "github",
    label: "GitHub",
    family: "GitHub",
    deployment: "cloud",
    roles: ["issueTracker", "sourceControl"],
    capabilities: allInOneCapabilities(),
    implementedCapabilities: issueAndSourceControlReadCapabilities()
  },
  "github-enterprise-cloud": {
    kind: "github-enterprise-cloud",
    label: "GitHub Enterprise Cloud",
    family: "GitHub",
    deployment: "enterprise-cloud",
    roles: ["issueTracker", "sourceControl"],
    capabilities: allInOneCapabilities(),
    implementedCapabilities: issueAndSourceControlReadCapabilities()
  },
  "github-enterprise-server": {
    kind: "github-enterprise-server",
    label: "GitHub Enterprise Server",
    family: "GitHub",
    deployment: "server",
    roles: ["issueTracker", "sourceControl"],
    capabilities: allInOneCapabilities(),
    implementedCapabilities: issueAndSourceControlReadCapabilities()
  },
  gitlab: {
    kind: "gitlab",
    label: "GitLab.com",
    family: "GitLab",
    deployment: "cloud",
    roles: ["issueTracker", "sourceControl"],
    capabilities: allInOneCapabilities(),
    implementedCapabilities: issueAndSourceControlReadCapabilities()
  },
  "gitlab-self-managed": {
    kind: "gitlab-self-managed",
    label: "GitLab Self-Managed",
    family: "GitLab",
    deployment: "self-managed",
    roles: ["issueTracker", "sourceControl"],
    capabilities: allInOneCapabilities(),
    implementedCapabilities: issueAndSourceControlReadCapabilities()
  },
  "bitbucket-cloud": {
    kind: "bitbucket-cloud",
    label: "Bitbucket Cloud",
    family: "Bitbucket",
    deployment: "cloud",
    roles: ["issueTracker", "sourceControl"],
    capabilities: allInOneCapabilities(),
    implementedCapabilities: issueAndSourceControlReadCapabilities()
  },
  "bitbucket-data-center": {
    kind: "bitbucket-data-center",
    label: "Bitbucket Data Center",
    family: "Bitbucket",
    deployment: "data-center",
    roles: ["sourceControl"],
    capabilities: sourceControlCapabilities(),
    implementedCapabilities: sourceControlCapabilities()
  },
  monday: {
    kind: "monday",
    label: "monday.com",
    family: "monday.com",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  "monday-dev": {
    kind: "monday-dev",
    label: "monday dev",
    family: "monday.com",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  linear: {
    kind: "linear",
    label: "Linear",
    family: "Linear",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  asana: {
    kind: "asana",
    label: "Asana",
    family: "Asana",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  trello: {
    kind: "trello",
    label: "Trello",
    family: "Trello",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  clickup: {
    kind: "clickup",
    label: "ClickUp",
    family: "ClickUp",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  notion: {
    kind: "notion",
    label: "Notion",
    family: "Notion",
    deployment: "cloud",
    roles: ["issueTracker", "documentation"],
    capabilities: issueCapabilities({ canPublishDocs: true }),
    implementedCapabilities: commentBackedIssueCapabilities({
      canPublishDocs: true,
      canPushHandoffStatus: true
    })
  },
  wrike: {
    kind: "wrike",
    label: "Wrike",
    family: "Wrike",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  basecamp: {
    kind: "basecamp",
    label: "Basecamp",
    family: "Basecamp",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  zenhub: {
    kind: "zenhub",
    label: "Zenhub",
    family: "Zenhub",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities({ canReadPullRequests: true }),
    implementedCapabilities: baseCapabilities({
      canReadItems: true
    })
  },
  shortcut: {
    kind: "shortcut",
    label: "Shortcut",
    family: "Shortcut",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  height: {
    kind: "height",
    label: "Height",
    family: "Height",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  "youtrack-cloud": {
    kind: "youtrack-cloud",
    label: "YouTrack Cloud",
    family: "YouTrack",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  "youtrack-server": {
    kind: "youtrack-server",
    label: "YouTrack Server",
    family: "YouTrack",
    deployment: "server",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  productboard: {
    kind: "productboard",
    label: "Productboard",
    family: "Productboard",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities({ canPushHandoffStatus: false }),
    implementedCapabilities: baseCapabilities({
      canReadItems: true
    })
  },
  "aha-roadmaps": {
    kind: "aha-roadmaps",
    label: "Aha! Roadmaps",
    family: "Aha!",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: baseCapabilities({
      canReadItems: true
    })
  },
  "servicenow-agile": {
    kind: "servicenow-agile",
    label: "ServiceNow Agile",
    family: "ServiceNow",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: baseCapabilities({
      canReadItems: true
    })
  },
  "jira-align": {
    kind: "jira-align",
    label: "Jira Align",
    family: "Jira",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: baseCapabilities({
      canReadItems: true
    })
  },
  rally: {
    kind: "rally",
    label: "Rally by Broadcom",
    family: "Broadcom ValueOps",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: baseCapabilities({
      canReadItems: true
    })
  },
  "targetprocess-cloud": {
    kind: "targetprocess-cloud",
    label: "Targetprocess",
    family: "Targetprocess",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: baseCapabilities({
      canReadItems: true
    })
  },
  "targetprocess-on-premise": {
    kind: "targetprocess-on-premise",
    label: "Targetprocess On-Premise",
    family: "Targetprocess",
    deployment: "on-premise",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: baseCapabilities({
      canReadItems: true
    })
  },
  "microsoft-planner": {
    kind: "microsoft-planner",
    label: "Microsoft Planner",
    family: "Microsoft",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: baseCapabilities({
      canReadItems: true
    })
  },
  "microsoft-project": {
    kind: "microsoft-project",
    label: "Microsoft Project",
    family: "Microsoft",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: baseCapabilities({
      canReadItems: true
    })
  },
  airtable: {
    kind: "airtable",
    label: "Airtable",
    family: "Airtable",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  smartsheet: {
    kind: "smartsheet",
    label: "Smartsheet",
    family: "Smartsheet",
    deployment: "cloud",
    roles: ["issueTracker"],
    capabilities: issueCapabilities(),
    implementedCapabilities: commentBackedIssueCapabilities({ canPushHandoffStatus: true })
  },
  coda: {
    kind: "coda",
    label: "Coda",
    family: "Coda",
    deployment: "cloud",
    roles: ["issueTracker", "documentation"],
    capabilities: issueCapabilities({ canPublishDocs: true }),
    implementedCapabilities: commentBackedIssueCapabilities({
      canPublishDocs: true,
      canPushHandoffStatus: true
    })
  },
  confluence: {
    kind: "confluence",
    label: "Confluence",
    family: "Confluence",
    deployment: "cloud",
    roles: ["documentation"],
    capabilities: baseCapabilities({ canPublishDocs: true }),
    implementedCapabilities: baseCapabilities({ canPublishDocs: true })
  },
  none: {
    kind: "none",
    label: "No source control",
    family: "None",
    deployment: "workspace",
    roles: ["sourceControl"],
    capabilities: baseCapabilities()
  }
};

export const platformProviderCatalog: Record<PlatformProviderKind, PlatformProviderMetadata> =
  Object.fromEntries(
    Object.entries(platformProviderCatalogEntries).map(([provider, metadata]) => {
      const implementedCapabilities = metadata.implementedCapabilities ?? baseCapabilities();
      const baseImplementedDepth = integrationDepthFor(implementedCapabilities);
      const implementedNativeMetadata =
        metadata.implementedNativeMetadata ??
        inferredNativeMetadataFor(metadata, implementedCapabilities);
      const backendFreeTargetDepth =
        metadata.backendFreeTargetDepth ?? backendFreeTargetDepthFor(metadata);
      const nativeCapabilityGaps =
        metadata.nativeCapabilityGaps ??
        nativeCapabilityGapsFor(
          metadata,
          implementedCapabilities,
          implementedNativeMetadata,
          backendFreeTargetDepth
        );
      const implementedDepth = depthWithNativeGaps(
        baseImplementedDepth,
        backendFreeTargetDepth,
        nativeCapabilityGaps
      );

      return [
        provider,
        {
          ...metadata,
          backendFreeTargetDepth,
          implementedCapabilities,
          implementedNativeMetadata,
          implementedDepth,
          nativeCapabilityGaps,
          platformCapabilities: metadata.capabilities
        }
      ];
    })
  ) as Record<PlatformProviderKind, PlatformProviderMetadata>;

export const trackerProviderLabels = Object.fromEntries(
  issueTrackerProviderKinds.map((kind) => [kind, platformProviderCatalog[kind].label])
) as Record<TrackerProviderKind, string>;

export const sourceControlProviderLabels = Object.fromEntries(
  sourceControlProviderKinds.map((kind) => [kind, platformProviderCatalog[kind].label])
) as Record<SourceControlProviderKind, string>;

export const documentationProviderLabels = Object.fromEntries(
  documentationProviderKinds.map((kind) => [kind, platformProviderCatalog[kind].label])
) as Record<DocumentationProviderKind, string>;
