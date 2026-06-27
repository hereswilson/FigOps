import { describe, expect, it } from "vitest";
import {
  platformProviderCatalog,
  type PlatformCapabilityFlags,
  type PlatformProviderKind,
  type PlatformRole
} from "@core/platform/TrackerProviderKind";
import {
  providerApiSampleProfiles,
  providersForPublicCanarySmokeTests
} from "@core/platform/ProviderApiSamples";

const implementedRoleNeedsSample = (
  capabilities: PlatformCapabilityFlags,
  role: PlatformRole
): boolean => {
  if (role === "issueTracker") {
    return capabilities.canReadItems;
  }

  if (role === "sourceControl") {
    return (
      capabilities.canReadPullRequests ||
      capabilities.canReadCommits ||
      capabilities.canReadBranches ||
      capabilities.canLinkBranches
    );
  }

  return capabilities.canPublishDocs;
};

describe("provider API sample profiles", () => {
  it("covers every cataloged provider so fixture work can start from official docs", () => {
    expect(Object.keys(providerApiSampleProfiles).sort()).toEqual(
      Object.keys(platformProviderCatalog).sort()
    );
  });

  it("records official docs and sample requests for every external provider", () => {
    const noneProfile = providerApiSampleProfiles.none;
    expect(noneProfile.liveTestMode).toBe("not-applicable");
    expect(noneProfile.officialDocs).toHaveLength(0);
    expect(noneProfile.sampleRequests).toHaveLength(0);

    const missingDocs: PlatformProviderKind[] = [];
    const nonHttpsDocs: PlatformProviderKind[] = [];
    const missingSamples: PlatformProviderKind[] = [];
    const missingRoleSamples: string[] = [];

    for (const [provider, metadata] of Object.entries(platformProviderCatalog) as [
      PlatformProviderKind,
      (typeof platformProviderCatalog)[PlatformProviderKind]
    ][]) {
      const profile = providerApiSampleProfiles[provider];
      if (provider === "none") {
        continue;
      }

      if (profile.officialDocs.length === 0) {
        missingDocs.push(provider);
      }

      if (!profile.officialDocs.every((doc) => doc.url.startsWith("https://"))) {
        nonHttpsDocs.push(provider);
      }

      if (profile.sampleRequests.length === 0) {
        missingSamples.push(provider);
      }

      for (const role of metadata.roles) {
        if (!implementedRoleNeedsSample(metadata.implementedCapabilities, role)) {
          continue;
        }

        if (!profile.sampleRequests.some((request) => request.role === role)) {
          missingRoleSamples.push(`${provider}:${role}`);
        }
      }
    }

    expect(missingDocs).toEqual([]);
    expect(nonHttpsDocs).toEqual([]);
    expect(missingSamples).toEqual([]);
    expect(missingRoleSamples).toEqual([]);
  });

  it("uses placeholders instead of real tenant ids, tokens, or customer URLs", () => {
    const serialized = JSON.stringify(providerApiSampleProfiles);

    expect(serialized).not.toMatch(/Bearer\s+[A-Za-z0-9._-]{12,}/);
    expect(serialized).not.toMatch(/PRIVATE-TOKEN:\s+[A-Za-z0-9._-]{12,}/);
    expect(serialized).not.toMatch(/pat_[A-Za-z0-9._-]+/i);
    expect(serialized).not.toMatch(/https:\/\/[a-z0-9-]+\.atlassian\.net/i);
  });

  it("keeps public canary smoke tests opt-in, read-only, and explicitly scoped", () => {
    const liveProviders = providersForPublicCanarySmokeTests();

    expect(liveProviders).toEqual([
      "bitbucket-cloud",
      "confluence",
      "github",
      "gitlab",
      "jira-cloud",
      "trello",
      "youtrack-cloud"
    ]);
    for (const provider of liveProviders) {
      const profile = providerApiSampleProfiles[provider];
      expect(profile.publicCanaryCoverage).not.toBe("none");
      expect(
        [
          "documentation-read",
          "full-read",
          "issue-read-demo",
          "metadata-only",
          "source-control-read"
        ].includes(profile.publicCanaryCoverage)
      ).toBe(true);
    }
  });

  it("requires credentialed or customer-owned sandboxes for providers without public sample data", () => {
    const invalidModes: PlatformProviderKind[] = [];
    const missingOperationalGuidance: PlatformProviderKind[] = [];

    for (const [provider, profile] of Object.entries(providerApiSampleProfiles) as [
      PlatformProviderKind,
      (typeof providerApiSampleProfiles)[PlatformProviderKind]
    ][]) {
      if (provider === "none" || profile.publicCanaryCoverage !== "none") {
        continue;
      }

      if (
        !["credentialed-sandbox", "customer-owned-demo", "docs-fixture-only"].includes(
          profile.liveTestMode
        )
      ) {
        invalidModes.push(provider);
      }

      if (
        !/fixture|sandbox|credential|token|key|demo|workspace|tenant|permission/i.test(
          profile.notes.join(" ")
        )
      ) {
        missingOperationalGuidance.push(provider);
      }
    }

    expect(invalidModes).toEqual([]);
    expect(missingOperationalGuidance).toEqual([]);
  });
});
