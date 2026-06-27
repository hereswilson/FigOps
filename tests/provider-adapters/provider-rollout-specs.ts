import { providerApiSampleProfiles } from "@core/platform/ProviderApiSamples";
import {
  platformProviderCatalog,
  type PlatformProviderKind,
  type PlatformRole
} from "@core/platform/TrackerProviderKind";

export type ProviderRolloutCapability =
  | "design-spec-push"
  | "documentation-native-metadata"
  | "documentation-publishing"
  | "handoff-status-push"
  | "issue-comment-write"
  | "issue-item-read"
  | "issue-native-metadata"
  | "source-control-linkage"
  | "source-control-native-metadata";

type ProviderRolloutBatch =
  | "source-hosted-issues"
  | "task-tools-core"
  | "product-planning"
  | "docs-workspace"
  | "enterprise-task-systems"
  | "microsoft-grid"
  | "lightweight-project";

interface ProviderNativeGapDefinition {
  readonly capability: ProviderRolloutCapability;
  readonly registrationTarget: "TaskProviderRegistry" | "DocumentationProviderRegistry";
  readonly notes: readonly string[];
}

export interface ProviderRolloutSpec {
  readonly provider: PlatformProviderKind;
  readonly providerFamily: string;
  readonly roles: readonly PlatformRole[];
  readonly capability: ProviderRolloutCapability;
  readonly nativeGapCategory: ProviderNativeGapCategory;
  readonly batch: ProviderRolloutBatch;
  readonly adapterClassName: string;
  readonly officialDocs: readonly string[];
  readonly requiredFixtureCases: readonly string[];
  readonly registrationTarget: "TaskProviderRegistry" | "DocumentationProviderRegistry";
  readonly notes: readonly string[];
}

const providerRolloutFixtureCasesByCapability: Record<
  ProviderRolloutCapability,
  readonly string[]
> = {
  "design-spec-push": [
    "spec-publish-success",
    "attachment-upload",
    "rich-text-body",
    "auth-failure",
    "rate-limit"
  ],
  "documentation-native-metadata": [
    "page-hierarchy",
    "search-result",
    "attachment",
    "version-history",
    "permission-denied"
  ],
  "documentation-publishing": [
    "publish-success",
    "update-existing",
    "auth-failure",
    "rate-limit"
  ],
  "handoff-status-push": [
    "status-success",
    "field-missing",
    "workflow-transition-denied",
    "auth-failure",
    "rate-limit"
  ],
  "issue-comment-write": [
    "comment-success",
    "comment-update",
    "permission-denied",
    "auth-failure",
    "rate-limit"
  ],
  "issue-item-read": [
    "success",
    "empty-result",
    "pagination",
    "auth-failure",
    "rate-limit"
  ],
  "issue-native-metadata": [
    "custom-fields",
    "workflow-state",
    "hierarchy",
    "missing-native-field",
    "auth-failure"
  ],
  "source-control-linkage": [
    "pull-request",
    "commit",
    "branch",
    "linked-branch",
    "rate-limit"
  ],
  "source-control-native-metadata": [
    "review-check",
    "branch-policy",
    "build-status",
    "code-owner",
    "permission-denied"
  ]
};

const nativeGapRolloutCatalog = {
  "Live native item reads and sprint/iteration coverage.": {
    capability: "issue-item-read",
    registrationTarget: "TaskProviderRegistry",
    notes: [
      "Add official item-read DTO fixtures before promoting native issue-tracker reads."
    ]
  },
  "Native comment, discussion, or activity writes.": {
    capability: "issue-comment-write",
    registrationTarget: "TaskProviderRegistry",
    notes: [
      "Cover provider-native comment and activity-write shapes before enabling writes."
    ]
  },
  "Native design-spec or attachment push.": {
    capability: "design-spec-push",
    registrationTarget: "TaskProviderRegistry",
    notes: [
      "Cover upload, attachment, rich-text, and provider-field behavior before design-spec push."
    ]
  },
  "Native handoff/status field updates.": {
    capability: "handoff-status-push",
    registrationTarget: "TaskProviderRegistry",
    notes: [
      "Cover provider workflow/status transitions before enabling handoff-status writes."
    ]
  },
  "Provider-specific native fields, workflow states, hierarchy, and custom metadata.": {
    capability: "issue-native-metadata",
    registrationTarget: "TaskProviderRegistry",
    notes: [
      "Cover provider-specific fields and hierarchy instead of flattening all task tools together."
    ]
  },
  "Native PR/MR, commit, branch, and branch-link metadata.": {
    capability: "source-control-linkage",
    registrationTarget: "TaskProviderRegistry",
    notes: [
      "Cover source-control linkage fixtures before claiming native branch or PR depth."
    ]
  },
  "Provider-specific review checks, branch policies, build status, and code-owner metadata.": {
    capability: "source-control-native-metadata",
    registrationTarget: "TaskProviderRegistry",
    notes: [
      "Cover provider-specific review and build metadata before promoting deep source-control behavior."
    ]
  },
  "Native documentation page create/update publishing.": {
    capability: "documentation-publishing",
    registrationTarget: "DocumentationProviderRegistry",
    notes: [
      "Cover provider-native page create/update DTOs before promoting documentation publishing."
    ]
  },
  "Native documentation hierarchy, search, attachments, and version history.": {
    capability: "documentation-native-metadata",
    registrationTarget: "DocumentationProviderRegistry",
    notes: [
      "Cover documentation hierarchy, search, attachment, and version-history fixtures before promoting deeper docs behavior."
    ]
  }
} as const satisfies Record<string, ProviderNativeGapDefinition>;

type ProviderNativeGapCategory = keyof typeof nativeGapRolloutCatalog;

const providerBatchByFamily: Record<string, ProviderRolloutBatch> = {
  "Aha!": "product-planning",
  Airtable: "microsoft-grid",
  Asana: "task-tools-core",
  "Azure DevOps": "enterprise-task-systems",
  Basecamp: "lightweight-project",
  Bitbucket: "source-hosted-issues",
  "Broadcom ValueOps": "product-planning",
  ClickUp: "task-tools-core",
  Coda: "docs-workspace",
  Confluence: "docs-workspace",
  GitHub: "source-hosted-issues",
  GitLab: "source-hosted-issues",
  Height: "lightweight-project",
  Jira: "enterprise-task-systems",
  Linear: "task-tools-core",
  Microsoft: "microsoft-grid",
  "monday.com": "task-tools-core",
  Notion: "docs-workspace",
  Productboard: "product-planning",
  ServiceNow: "enterprise-task-systems",
  Smartsheet: "microsoft-grid",
  Shortcut: "lightweight-project",
  Targetprocess: "product-planning",
  Trello: "lightweight-project",
  Wrike: "lightweight-project",
  YouTrack: "lightweight-project",
  Zenhub: "source-hosted-issues"
};

const nativeGapRolloutDefinitionFor = (
  nativeGapCategory: string
): ProviderNativeGapDefinition & { readonly category: ProviderNativeGapCategory } => {
  const definition = nativeGapRolloutCatalog[nativeGapCategory as ProviderNativeGapCategory];
  if (!definition) {
    throw new Error(`Missing provider rollout definition for native gap: ${nativeGapCategory}`);
  }

  return {
    ...definition,
    category: nativeGapCategory as ProviderNativeGapCategory
  };
};

const toPascalCase = (value: string): string =>
  value
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join("");

const adapterClassNameFor = (
  provider: PlatformProviderKind,
  capability: ProviderRolloutCapability
): string => `${toPascalCase(provider)}${toPascalCase(capability)}RolloutAdapter`;

const batchForProvider = (family: string): ProviderRolloutBatch =>
  providerBatchByFamily[family] ?? "lightweight-project";

export const providerRolloutSpecs: readonly ProviderRolloutSpec[] = Object.values(
  platformProviderCatalog
).flatMap((metadata) =>
  metadata.nativeCapabilityGaps.map((nativeGapCategory) => {
    const definition = nativeGapRolloutDefinitionFor(nativeGapCategory);
    const sampleProfile = providerApiSampleProfiles[metadata.kind];

    return {
      provider: metadata.kind,
      providerFamily: metadata.family,
      roles: metadata.roles,
      capability: definition.capability,
      nativeGapCategory: definition.category,
      batch: batchForProvider(metadata.family),
      adapterClassName: adapterClassNameFor(metadata.kind, definition.capability),
      officialDocs: sampleProfile.officialDocs.map((doc) => doc.url),
      requiredFixtureCases: providerRolloutFixtureCasesByCapability[definition.capability],
      registrationTarget: definition.registrationTarget,
      notes: [...definition.notes, ...sampleProfile.notes]
    };
  })
);
