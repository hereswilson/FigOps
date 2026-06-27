import type { PlatformCapabilityFlags } from "@core/platform/TrackerProviderKind";

export type ProviderCapabilityName = keyof PlatformCapabilityFlags;
export type DegradedCapabilityStatus = "degraded" | "unavailable";

export const providerCapabilityOrder = [
  "canReadItems",
  "canWriteComments",
  "canPushDesignSpec",
  "canPushHandoffStatus",
  "canReadPullRequests",
  "canReadCommits",
  "canReadBranches",
  "canLinkBranches",
  "canPublishDocs"
] as const satisfies readonly ProviderCapabilityName[];

export const providerCapabilityLabels: Record<ProviderCapabilityName, string> = {
  canReadItems: "Items",
  canWriteComments: "Comments",
  canPushDesignSpec: "Design spec push",
  canPushHandoffStatus: "Handoff status push",
  canReadPullRequests: "Pull requests",
  canReadCommits: "Commits",
  canReadBranches: "Branches",
  canLinkBranches: "Branch links",
  canPublishDocs: "Documentation publishing"
};
