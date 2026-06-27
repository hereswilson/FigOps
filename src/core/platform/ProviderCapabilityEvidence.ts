import { providerApiSampleProfiles, type ProviderLiveTestMode } from "./ProviderApiSamples";
import { platformSetupGuides } from "./PlatformSetupGuide";
import type {
  PlatformCapabilityFlags,
  PlatformProviderKind
} from "./TrackerProviderKind";

export const capabilityKeys = [
  "canReadItems",
  "canWriteComments",
  "canPushDesignSpec",
  "canPushHandoffStatus",
  "canReadPullRequests",
  "canReadCommits",
  "canReadBranches",
  "canLinkBranches",
  "canPublishDocs"
] as const satisfies readonly (keyof PlatformCapabilityFlags)[];

export type ProviderCapabilityKey = (typeof capabilityKeys)[number];

export type ProviderCapabilityChannel =
  | "native-adapter"
  | "comment-backed"
  | "source-control-adapter"
  | "documentation-adapter";

export type ProviderNativePromotion = "native" | "not-native";

export type ProviderReleaseEvidenceStatus =
  | "fixture-backed"
  | "public-canary-backed"
  | "credentialed-sandbox-required"
  | "customer-evidence-required"
  | "docs-fixture-only";

export interface ProviderCapabilityEvidence {
  readonly provider: PlatformProviderKind;
  readonly capability: ProviderCapabilityKey;
  readonly channel: ProviderCapabilityChannel;
  readonly nativePromotion: ProviderNativePromotion;
  readonly adapterEvidence: string;
  readonly fixtureEvidence: string;
  readonly setupEvidence: string;
  readonly sampleEvidence: string;
  readonly diagnosticEvidence: string;
  readonly liveEvidenceMode: ProviderLiveTestMode;
  readonly releaseEvidenceStatus: ProviderReleaseEvidenceStatus;
  readonly notes: readonly string[];
}

export type ProviderCapabilityEvidenceRecord = Partial<
  Record<ProviderCapabilityKey, ProviderCapabilityEvidence>
>;

export type ProviderCapabilityEvidenceCatalog = Record<
  PlatformProviderKind,
  ProviderCapabilityEvidenceRecord
>;

const releaseEvidenceFor = (
  liveEvidenceMode: ProviderLiveTestMode
): ProviderReleaseEvidenceStatus => {
  switch (liveEvidenceMode) {
    case "public-read":
      return "public-canary-backed";
    case "credentialed-sandbox":
      return "credentialed-sandbox-required";
    case "customer-owned-demo":
      return "customer-evidence-required";
    case "docs-fixture-only":
      return "docs-fixture-only";
    case "not-applicable":
      return "fixture-backed";
  }
};

const evidence = (
  provider: PlatformProviderKind,
  capability: ProviderCapabilityKey,
  channel: ProviderCapabilityChannel,
  nativePromotion: ProviderNativePromotion,
  adapterEvidence: string,
  fixtureEvidence: string,
  diagnosticEvidence: string,
  notes: readonly string[] = []
): ProviderCapabilityEvidence => {
  const profile = providerApiSampleProfiles[provider];
  const setupGuide = platformSetupGuides[provider];

  return {
    provider,
    capability,
    channel,
    nativePromotion,
    adapterEvidence,
    fixtureEvidence,
    setupEvidence: `${provider}: ${setupGuide.tokenLabel}`,
    sampleEvidence: `${profile.provider}: ${profile.officialDocs
      .map((doc) => doc.label)
      .join(", ")}`,
    diagnosticEvidence,
    liveEvidenceMode: profile.liveTestMode,
    releaseEvidenceStatus: releaseEvidenceFor(profile.liveTestMode),
    notes
  };
};

const nativeIssueTrackerEvidence = (
  provider: PlatformProviderKind,
  adapterEvidence: string,
  fixtureEvidence: string,
  diagnosticEvidence: string
): ProviderCapabilityEvidenceRecord => ({
  canReadItems: evidence(
    provider,
    "canReadItems",
    "native-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  ),
  canWriteComments: evidence(
    provider,
    "canWriteComments",
    "native-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  ),
  canPushDesignSpec: evidence(
    provider,
    "canPushDesignSpec",
    "native-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  ),
  canPushHandoffStatus: evidence(
    provider,
    "canPushHandoffStatus",
    "native-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  )
});

const commentBackedIssueTrackerEvidence = (
  provider: PlatformProviderKind,
  adapterEvidence: string,
  fixtureEvidence: string,
  diagnosticEvidence: string,
  options: { readonly hasNativeHandoffStatus: boolean } = { hasNativeHandoffStatus: true }
): ProviderCapabilityEvidenceRecord => ({
  canReadItems: evidence(
    provider,
    "canReadItems",
    "native-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  ),
  canWriteComments: evidence(
    provider,
    "canWriteComments",
    "native-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  ),
  canPushDesignSpec: evidence(
    provider,
    "canPushDesignSpec",
    "comment-backed",
    "not-native",
    "CommentBackedDesignSpecWriter wraps the provider comment writer.",
    fixtureEvidence,
    diagnosticEvidence,
    ["Design spec handoff works locally through comments, but does not prove native attachment/spec-field parity."]
  ),
  ...(options.hasNativeHandoffStatus
    ? {
        canPushHandoffStatus: evidence(
          provider,
          "canPushHandoffStatus",
          "native-adapter",
          "native",
          adapterEvidence,
          fixtureEvidence,
          diagnosticEvidence
        )
      }
    : {})
});

const readOnlyIssueTrackerEvidence = (
  provider: PlatformProviderKind,
  adapterEvidence: string,
  fixtureEvidence: string,
  diagnosticEvidence: string
): ProviderCapabilityEvidenceRecord => ({
  canReadItems: evidence(
    provider,
    "canReadItems",
    "native-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  )
});

const sourceControlEvidence = (
  provider: PlatformProviderKind,
  adapterEvidence: string,
  fixtureEvidence: string,
  diagnosticEvidence: string
): ProviderCapabilityEvidenceRecord => ({
  canReadPullRequests: evidence(
    provider,
    "canReadPullRequests",
    "source-control-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  ),
  canReadCommits: evidence(
    provider,
    "canReadCommits",
    "source-control-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  ),
  canReadBranches: evidence(
    provider,
    "canReadBranches",
    "source-control-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  ),
  canLinkBranches: evidence(
    provider,
    "canLinkBranches",
    "source-control-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  )
});

const documentationEvidence = (
  provider: PlatformProviderKind,
  adapterEvidence: string,
  fixtureEvidence: string,
  diagnosticEvidence: string
): ProviderCapabilityEvidenceRecord => ({
  canPublishDocs: evidence(
    provider,
    "canPublishDocs",
    "documentation-adapter",
    "native",
    adapterEvidence,
    fixtureEvidence,
    diagnosticEvidence
  )
});

const sourceHostedEvidence = (
  provider: PlatformProviderKind,
  adapterEvidence: string,
  fixtureEvidence: string,
  diagnosticEvidence: string
): ProviderCapabilityEvidenceRecord => ({
  ...commentBackedIssueTrackerEvidence(provider, adapterEvidence, fixtureEvidence, diagnosticEvidence),
  ...sourceControlEvidence(provider, adapterEvidence, fixtureEvidence, diagnosticEvidence)
});

export const providerCapabilityEvidence: ProviderCapabilityEvidenceCatalog = {
  "azure-devops": {
    ...nativeIssueTrackerEvidence(
      "azure-devops",
      "AzureDevOpsTrackerAdapter",
      "tests/provider-adapters/azure-devops*",
      "settings connection diagnostics plus native field discovery"
    ),
    ...sourceControlEvidence(
      "azure-devops",
      "AzureDevOpsTrackerAdapter",
      "tests/provider-adapters/azure-devops*",
      "settings connection diagnostics plus source-control diagnostics"
    )
  },
  "azure-devops-server": {
    ...nativeIssueTrackerEvidence(
      "azure-devops-server",
      "AzureDevOpsTrackerAdapter with server collection/base URL handling",
      "tests/provider-adapters/azure-devops-server*",
      "settings connection diagnostics plus native field discovery"
    ),
    ...sourceControlEvidence(
      "azure-devops-server",
      "AzureDevOpsTrackerAdapter with server collection/base URL handling",
      "tests/provider-adapters/azure-devops-server*",
      "settings connection diagnostics plus source-control diagnostics"
    )
  },
  "jira-cloud": nativeIssueTrackerEvidence(
    "jira-cloud",
    "JiraCloudTrackerAdapter",
    "tests/provider-adapters/jira-cloud*",
    "settings connection diagnostics plus native field discovery"
  ),
  "jira-data-center": nativeIssueTrackerEvidence(
    "jira-data-center",
    "JiraDataCenterTrackerAdapter",
    "tests/provider-adapters/jira-data-center*",
    "settings connection diagnostics plus native field discovery"
  ),
  github: sourceHostedEvidence(
    "github",
    "GitHubIssueTrackerAdapter and GitHubSourceControlAdapter",
    "tests/provider-adapters/github*",
    "setup diagnostics, trusted URL policy, and source-control diagnostics"
  ),
  "github-enterprise-cloud": sourceHostedEvidence(
    "github-enterprise-cloud",
    "GitHubIssueTrackerAdapter and GitHubSourceControlAdapter with enterprise-cloud config",
    "tests/provider-adapters/github-enterprise-cloud*",
    "setup diagnostics, trusted URL policy, and source-control diagnostics"
  ),
  "github-enterprise-server": sourceHostedEvidence(
    "github-enterprise-server",
    "GitHubIssueTrackerAdapter and GitHubSourceControlAdapter with enterprise server base URL",
    "tests/provider-adapters/github-enterprise-server*",
    "setup diagnostics, trusted URL policy, and source-control diagnostics"
  ),
  gitlab: sourceHostedEvidence(
    "gitlab",
    "GitLabIssueTrackerAdapter and GitLabSourceControlAdapter",
    "tests/provider-adapters/gitlab*",
    "setup diagnostics, trusted URL policy, and source-control diagnostics"
  ),
  "gitlab-self-managed": sourceHostedEvidence(
    "gitlab-self-managed",
    "GitLabIssueTrackerAdapter and GitLabSourceControlAdapter with self-managed base URL",
    "tests/provider-adapters/gitlab-self-managed*",
    "setup diagnostics, trusted URL policy, and source-control diagnostics"
  ),
  "bitbucket-cloud": sourceHostedEvidence(
    "bitbucket-cloud",
    "BitbucketCloudIssueTrackerAdapter and BitbucketCloudSourceControlAdapter",
    "tests/provider-adapters/bitbucket-cloud*",
    "setup diagnostics, trusted URL policy, and source-control diagnostics"
  ),
  "bitbucket-data-center": sourceControlEvidence(
    "bitbucket-data-center",
    "BitbucketDataCenterSourceControlAdapter",
    "tests/provider-adapters/bitbucket-data-center*",
    "setup diagnostics and source-control diagnostics"
  ),
  monday: commentBackedIssueTrackerEvidence(
    "monday",
    "MondayTrackerAdapter",
    "tests/provider-adapters/monday*",
    "setup diagnostics plus native field discovery"
  ),
  "monday-dev": commentBackedIssueTrackerEvidence(
    "monday-dev",
    "MondayTrackerAdapter",
    "tests/provider-adapters/monday-dev*",
    "setup diagnostics plus native field discovery"
  ),
  linear: commentBackedIssueTrackerEvidence(
    "linear",
    "LinearTrackerAdapter",
    "tests/provider-adapters/linear*",
    "setup diagnostics plus native field discovery"
  ),
  asana: commentBackedIssueTrackerEvidence(
    "asana",
    "AsanaTrackerAdapter",
    "tests/provider-adapters/asana*",
    "setup diagnostics plus native field discovery"
  ),
  trello: commentBackedIssueTrackerEvidence(
    "trello",
    "TrelloTrackerAdapter",
    "tests/provider-adapters/trello*",
    "setup diagnostics plus native field discovery"
  ),
  clickup: commentBackedIssueTrackerEvidence(
    "clickup",
    "ClickUpTrackerAdapter",
    "tests/provider-adapters/clickup*",
    "setup diagnostics plus native field discovery"
  ),
  notion: {
    ...commentBackedIssueTrackerEvidence(
      "notion",
      "NotionIssueTrackerAdapter",
      "tests/provider-adapters/notion*",
      "setup diagnostics plus native field discovery"
    ),
    ...documentationEvidence(
      "notion",
      "NotionDocumentationAdapter",
      "tests/provider-adapters/notion-documentation*",
      "documentation setup diagnostics"
    )
  },
  wrike: commentBackedIssueTrackerEvidence(
    "wrike",
    "WrikeTrackerAdapter",
    "tests/provider-adapters/wrike*",
    "setup diagnostics plus native field discovery"
  ),
  basecamp: commentBackedIssueTrackerEvidence(
    "basecamp",
    "BasecampTrackerAdapter",
    "tests/provider-adapters/basecamp*",
    "setup diagnostics plus native field discovery"
  ),
  zenhub: readOnlyIssueTrackerEvidence(
    "zenhub",
    "ZenhubTrackerAdapter",
    "tests/provider-adapters/zenhub*",
    "setup diagnostics plus native field discovery"
  ),
  shortcut: commentBackedIssueTrackerEvidence(
    "shortcut",
    "ShortcutTrackerAdapter",
    "tests/provider-adapters/shortcut*",
    "setup diagnostics plus native field discovery"
  ),
  height: commentBackedIssueTrackerEvidence(
    "height",
    "HeightTrackerAdapter",
    "tests/provider-adapters/height*",
    "setup diagnostics plus native field discovery"
  ),
  "youtrack-cloud": commentBackedIssueTrackerEvidence(
    "youtrack-cloud",
    "YouTrackTrackerAdapter",
    "tests/provider-adapters/youtrack-cloud*",
    "setup diagnostics plus native field discovery"
  ),
  "youtrack-server": commentBackedIssueTrackerEvidence(
    "youtrack-server",
    "YouTrackTrackerAdapter",
    "tests/provider-adapters/youtrack-server*",
    "setup diagnostics plus native field discovery"
  ),
  productboard: readOnlyIssueTrackerEvidence(
    "productboard",
    "ProductboardTrackerAdapter",
    "tests/provider-adapters/productboard*",
    "setup diagnostics"
  ),
  "aha-roadmaps": readOnlyIssueTrackerEvidence(
    "aha-roadmaps",
    "AhaRoadmapsTrackerAdapter",
    "tests/provider-adapters/aha-roadmaps*",
    "setup diagnostics"
  ),
  "servicenow-agile": readOnlyIssueTrackerEvidence(
    "servicenow-agile",
    "ServiceNowAgileTrackerAdapter",
    "tests/provider-adapters/servicenow-agile*",
    "setup diagnostics"
  ),
  "jira-align": readOnlyIssueTrackerEvidence(
    "jira-align",
    "JiraAlignTrackerAdapter",
    "tests/provider-adapters/jira-align*",
    "setup diagnostics"
  ),
  rally: readOnlyIssueTrackerEvidence(
    "rally",
    "RallyTrackerAdapter",
    "tests/provider-adapters/rally*",
    "setup diagnostics"
  ),
  "targetprocess-cloud": readOnlyIssueTrackerEvidence(
    "targetprocess-cloud",
    "TargetprocessTrackerAdapter",
    "tests/provider-adapters/targetprocess-cloud*",
    "setup diagnostics"
  ),
  "targetprocess-on-premise": readOnlyIssueTrackerEvidence(
    "targetprocess-on-premise",
    "TargetprocessTrackerAdapter with on-premise base URL",
    "tests/provider-adapters/targetprocess-on-premise*",
    "setup diagnostics"
  ),
  "microsoft-planner": readOnlyIssueTrackerEvidence(
    "microsoft-planner",
    "MicrosoftPlannerTrackerAdapter",
    "tests/provider-adapters/microsoft-planner*",
    "setup diagnostics"
  ),
  "microsoft-project": readOnlyIssueTrackerEvidence(
    "microsoft-project",
    "MicrosoftProjectTrackerAdapter",
    "tests/provider-adapters/microsoft-project*",
    "setup diagnostics"
  ),
  airtable: commentBackedIssueTrackerEvidence(
    "airtable",
    "AirtableTrackerAdapter",
    "tests/provider-adapters/airtable*",
    "setup diagnostics plus native field discovery"
  ),
  smartsheet: commentBackedIssueTrackerEvidence(
    "smartsheet",
    "SmartsheetTrackerAdapter",
    "tests/provider-adapters/smartsheet*",
    "setup diagnostics plus native field discovery"
  ),
  coda: {
    ...commentBackedIssueTrackerEvidence(
      "coda",
      "CodaIssueTrackerAdapter",
      "tests/provider-adapters/coda*",
      "setup diagnostics plus native field discovery"
    ),
    ...documentationEvidence(
      "coda",
      "CodaDocumentationAdapter",
      "tests/provider-adapters/coda-documentation*",
      "documentation setup diagnostics"
    )
  },
  confluence: documentationEvidence(
    "confluence",
    "ConfluenceDocumentationAdapter",
    "tests/provider-adapters/confluence-documentation*",
    "documentation setup diagnostics"
  ),
  none: {}
};

export const hasNativeCapabilityEvidence = (
  provider: PlatformProviderKind,
  capability: ProviderCapabilityKey
): boolean => providerCapabilityEvidence[provider][capability]?.nativePromotion === "native";
