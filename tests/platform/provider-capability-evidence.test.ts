import { describe, expect, it } from "vitest";
import {
  capabilityKeys,
  providerCapabilityEvidence,
  type ProviderCapabilityEvidence
} from "@core/platform/ProviderCapabilityEvidence";
import { providerApiSampleProfiles } from "@core/platform/ProviderApiSamples";
import { platformSetupGuides } from "@core/platform/PlatformSetupGuide";
import {
  platformIntegrationDepthRank,
  platformProviderCatalog
} from "@core/platform/TrackerProviderKind";
import {
  allowedProviderReleaseWording,
  missingProviderReleaseEvidence,
  releaseProviderScopeRows,
  releaseScopeForLiveEvidenceMode
} from "@core/platform/ProviderReleaseScope";

describe("provider capability evidence", () => {
  it("covers every cataloged provider and every implemented capability", () => {
    Object.values(platformProviderCatalog).forEach((metadata) => {
      const evidence = providerCapabilityEvidence[metadata.kind];
      expect(evidence, `${metadata.kind} must have a capability evidence record`).toBeDefined();

      capabilityKeys
        .filter((capability) => metadata.implementedCapabilities[capability])
        .forEach((capability) => {
          const entry = evidence[capability];
          expect(
            entry,
            `${metadata.kind}.${capability} needs implementation evidence`
          ).toBeDefined();
          assertCompleteEvidence(entry as ProviderCapabilityEvidence, metadata.kind, capability);
        });
    });
  });

  it("uses checked-in provider sample and setup evidence for implemented capabilities", () => {
    Object.values(platformProviderCatalog).forEach((metadata) => {
      const evidence = providerCapabilityEvidence[metadata.kind];
      const profile = providerApiSampleProfiles[metadata.kind];
      const setupGuide = platformSetupGuides[metadata.kind];

      capabilityKeys
        .filter((capability) => metadata.implementedCapabilities[capability])
        .forEach((capability) => {
          const entry = evidence[capability] as ProviderCapabilityEvidence;
          expect(entry.liveEvidenceMode).toBe(profile.liveTestMode);
          expect(entry.sampleEvidence).toContain(profile.provider);
          expect(entry.setupEvidence).toContain(setupGuide.tokenLabel);
        });
    });
  });

  it("keeps comment-backed design spec pushes out of native parity claims", () => {
    const commentBackedSpecEntries = Object.values(providerCapabilityEvidence).flatMap((evidence) =>
      evidence.canPushDesignSpec?.channel === "comment-backed"
        ? [evidence.canPushDesignSpec]
        : []
    );

    expect(commentBackedSpecEntries.length).toBeGreaterThan(0);

    commentBackedSpecEntries.forEach((entry) => {
      const metadata = platformProviderCatalog[entry.provider];
      expect(entry.nativePromotion).toBe("not-native");
      expect(metadata.nativeCapabilityGaps).toContain("Native design-spec or attachment push.");
      expect(platformIntegrationDepthRank[metadata.implementedDepth]).toBeLessThan(
        platformIntegrationDepthRank[metadata.backendFreeTargetDepth]
      );
    });
  });

  it("derives release provider scope from live evidence mode instead of hand-maintained claims", () => {
    expect(releaseScopeForLiveEvidenceMode("public-read")).toBe("public-read-canary-only");
    expect(releaseScopeForLiveEvidenceMode("credentialed-sandbox")).toBe(
      "credentialed-sandbox-required"
    );
    expect(releaseScopeForLiveEvidenceMode("customer-owned-demo")).toBe(
      "customer-evidence-required"
    );
    expect(releaseScopeForLiveEvidenceMode("docs-fixture-only")).toBe("docs-fixture-only");
    expect(releaseScopeForLiveEvidenceMode("not-applicable")).toBe("not-an-external-provider");

    releaseProviderScopeRows.forEach((row) => {
      const metadata = platformProviderCatalog[row.providerKind];
      const liveEvidenceMode = providerApiSampleProfiles[row.providerKind].liveTestMode;

      expect(row.label).toBe(metadata.label);
      expect(row.roles).toBe(metadata.roles.join(", "));
      expect(row.implementedDepth).toBe(metadata.implementedDepth);
      expect(row.liveEvidenceMode).toBe(liveEvidenceMode);
      expect(row.releaseScope).toBe(releaseScopeForLiveEvidenceMode(liveEvidenceMode));
      expect(row.allowedWording).toBe(allowedProviderReleaseWording(liveEvidenceMode));
      expect(row.missingEvidence).toBe(missingProviderReleaseEvidence(liveEvidenceMode));
    });
  });
});

const assertCompleteEvidence = (
  entry: ProviderCapabilityEvidence,
  provider: string,
  capability: string
) => {
  expect(entry.provider).toBe(provider);
  expect(entry.capability).toBe(capability);
  expect(entry.channel.length).toBeGreaterThan(0);
  expect(entry.nativePromotion.length).toBeGreaterThan(0);
  expect(entry.adapterEvidence.length).toBeGreaterThan(0);
  expect(entry.fixtureEvidence.length).toBeGreaterThan(0);
  expect(entry.setupEvidence.length).toBeGreaterThan(0);
  expect(entry.sampleEvidence.length).toBeGreaterThan(0);
  expect(entry.diagnosticEvidence.length).toBeGreaterThan(0);
  expect(entry.releaseEvidenceStatus.length).toBeGreaterThan(0);
};
