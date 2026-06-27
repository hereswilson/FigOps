import { describe, expect, it } from "vitest";
import { platformProviderCatalog } from "@core/platform/TrackerProviderKind";

const issueNativeGap =
  "Provider-specific native fields, workflow states, hierarchy, and custom metadata.";
const sourceControlNativeGap =
  "Provider-specific review checks, branch policies, build status, and code-owner metadata.";
const documentationNativeGap =
  "Native documentation hierarchy, search, attachments, and version history.";

describe("platform native metadata coverage", () => {
  it("tracks issue-tracker native metadata separately from broad integration depth", () => {
    const readableIssueTrackers = Object.values(platformProviderCatalog)
      .filter(
        (metadata) =>
          metadata.roles.includes("issueTracker") &&
          metadata.implementedCapabilities.canReadItems
      )
      .map((metadata) => metadata.kind)
      .sort();

    const advertisedIssueMetadata = Object.values(platformProviderCatalog)
      .filter((metadata) => metadata.implementedNativeMetadata.issueTracker)
      .map((metadata) => metadata.kind)
      .sort();

    expect(advertisedIssueMetadata).toEqual(readableIssueTrackers);
    expect(platformProviderCatalog.asana.nativeCapabilityGaps).not.toContain(issueNativeGap);
    expect(platformProviderCatalog.wrike.nativeCapabilityGaps).not.toContain(issueNativeGap);
    expect(platformProviderCatalog["jira-cloud"].nativeCapabilityGaps).not.toContain(
      issueNativeGap
    );
  });

  it("keeps source-control and documentation native metadata unclaimed until those lanes exist", () => {
    expect(platformProviderCatalog.github.implementedNativeMetadata.issueTracker).toBe(true);
    expect(platformProviderCatalog.github.implementedNativeMetadata.sourceControl).toBe(false);
    expect(platformProviderCatalog.github.nativeCapabilityGaps).toContain(sourceControlNativeGap);

    expect(platformProviderCatalog.confluence.implementedNativeMetadata.documentation).toBe(false);
    expect(platformProviderCatalog.confluence.nativeCapabilityGaps).toContain(
      documentationNativeGap
    );
  });
});
