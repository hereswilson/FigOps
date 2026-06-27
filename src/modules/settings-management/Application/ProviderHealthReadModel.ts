import {
  providerCapabilityLabels,
  type DegradedCapabilityStatus,
  type ProviderCapabilityName
} from "../Domain/DegradedCapability";
import {
  providerHealthFailureDefinitions,
  type ProviderHealthFailureKind,
  type ProviderHealthSnapshot,
  type ProviderHealthStatus
} from "../Domain/ProviderHealth";
import { match } from "ts-pattern";

type ProviderHealthBadgeTone = "critical" | "success" | "warning";

export interface ProviderHealthBadgeViewModel {
  readonly label: string;
  readonly tone: ProviderHealthBadgeTone;
}

interface DegradedCapabilityBadgeViewModel {
  readonly badge: ProviderHealthBadgeViewModel;
  readonly capability: ProviderCapabilityName;
  readonly detail: string;
  readonly label: string;
  readonly reasonCodes: readonly ProviderHealthFailureKind[];
  readonly retryAfterSeconds?: number;
  readonly status: DegradedCapabilityStatus;
}

export interface ProviderHealthReadModel {
  readonly checkedAt: string;
  readonly degradedCapabilityBadges: readonly DegradedCapabilityBadgeViewModel[];
  readonly provider: ProviderHealthSnapshot["provider"];
  readonly providerLabel: string;
  readonly status: ProviderHealthStatus;
  readonly statusBadge: ProviderHealthBadgeViewModel;
  readonly summary: string;
}

export const buildProviderHealthReadModel = (
  snapshot: ProviderHealthSnapshot
): ProviderHealthReadModel => ({
  checkedAt: snapshot.checkedAt,
  degradedCapabilityBadges: snapshot.degradedCapabilities.map((capability) => {
    const strongestReason = strongestReasonFor(capability.reasonCodes);
    const definition = providerHealthFailureDefinitions[strongestReason];

    return {
      badge: {
        label: definition.badgeLabel,
        tone: toneForCapabilityStatus(capability.status)
      },
      capability: capability.capability,
      detail: capability.messages.join(" "),
      label: providerCapabilityLabels[capability.capability],
      reasonCodes: capability.reasonCodes,
      ...(capability.retryAfterSeconds === undefined
        ? {}
        : { retryAfterSeconds: capability.retryAfterSeconds }),
      status: capability.status
    };
  }),
  provider: snapshot.provider,
  providerLabel: snapshot.providerLabel,
  status: snapshot.status,
  statusBadge: badgeForProviderStatus(snapshot.status),
  summary: snapshot.summary
});

const strongestReasonFor = (
  reasonCodes: readonly ProviderHealthFailureKind[]
): ProviderHealthFailureKind =>
  reasonCodes.reduce((strongest, candidate) =>
    failureRank(candidate) > failureRank(strongest) ? candidate : strongest
  );

const failureRank = (kind: ProviderHealthFailureKind): number =>
  providerHealthFailureDefinitions[kind].capabilityStatus === "unavailable" ? 2 : 1;

const badgeForProviderStatus = (
  status: ProviderHealthStatus
): ProviderHealthBadgeViewModel =>
  match(status)
    .with("healthy", () => ({
      label: "Healthy",
      tone: "success" as const
    }))
    .with("degraded", () => ({
      label: "Degraded",
      tone: "warning" as const
    }))
    .with("unavailable", () => ({
      label: "Unavailable",
      tone: "critical" as const
    }))
    .exhaustive();

const toneForCapabilityStatus = (
  status: DegradedCapabilityStatus
): ProviderHealthBadgeTone =>
  match(status)
    .with("degraded", () => "warning" as const)
    .with("unavailable", () => "critical" as const)
    .exhaustive();
