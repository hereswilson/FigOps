import { providerApiSampleProfiles, type ProviderLiveTestMode } from "./ProviderApiSamples";
import { platformProviderCatalog, type PlatformProviderKind } from "./TrackerProviderKind";

export type ProviderReleaseScope =
  | "credentialed-sandbox-required"
  | "customer-evidence-required"
  | "docs-fixture-only"
  | "not-an-external-provider"
  | "public-read-canary-only";

export interface ProviderReleaseScopeRow {
  readonly providerKind: PlatformProviderKind;
  readonly label: string;
  readonly roles: string;
  readonly implementedDepth: string;
  readonly liveEvidenceMode: ProviderLiveTestMode;
  readonly releaseScope: ProviderReleaseScope;
  readonly allowedWording: string;
  readonly missingEvidence: string;
}

const externalProviderMissingEvidence =
  "Credentialed provider sandbox or customer-owned demo plus manifest-domain evidence for configured host.";

export const releaseScopeForLiveEvidenceMode = (
  liveEvidenceMode: ProviderLiveTestMode
): ProviderReleaseScope => {
  switch (liveEvidenceMode) {
    case "public-read":
      return "public-read-canary-only";
    case "credentialed-sandbox":
      return "credentialed-sandbox-required";
    case "customer-owned-demo":
      return "customer-evidence-required";
    case "docs-fixture-only":
      return "docs-fixture-only";
    case "not-applicable":
      return "not-an-external-provider";
  }
};

export const allowedProviderReleaseWording = (
  liveEvidenceMode: ProviderLiveTestMode
): string => {
  switch (liveEvidenceMode) {
    case "public-read":
      return "Adapter evidence and public read canary are available; public canary does not prove tenant permissions, writes, or enterprise hosts.";
    case "credentialed-sandbox":
      return "Fixture-tested adapter evidence is available; live provider claim requires credentialed provider sandbox evidence.";
    case "customer-owned-demo":
      return "Fixture-tested adapter evidence is available; live provider claim requires a customer-owned demo.";
    case "docs-fixture-only":
      return "Fixture-tested adapter evidence is available from docs fixtures only; no live provider claim.";
    case "not-applicable":
      return "No external provider claim; this is a local source-control disabled option.";
  }
};

export const missingProviderReleaseEvidence = (
  liveEvidenceMode: ProviderLiveTestMode
): string =>
  liveEvidenceMode === "not-applicable"
    ? "No external provider evidence required for this non-provider option."
    : externalProviderMissingEvidence;

export const releaseProviderScopeRows: readonly ProviderReleaseScopeRow[] = Object.values(
  platformProviderCatalog
).map((metadata) => {
  const liveEvidenceMode = providerApiSampleProfiles[metadata.kind].liveTestMode;

  return {
    providerKind: metadata.kind,
    label: metadata.label,
    roles: metadata.roles.join(", "),
    implementedDepth: metadata.implementedDepth,
    liveEvidenceMode,
    releaseScope: releaseScopeForLiveEvidenceMode(liveEvidenceMode),
    allowedWording: allowedProviderReleaseWording(liveEvidenceMode),
    missingEvidence: missingProviderReleaseEvidence(liveEvidenceMode)
  };
});
