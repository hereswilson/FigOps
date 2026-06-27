import {
  platformProviderCatalog,
  type PlatformCapabilityFlags,
  type PlatformProviderKind
} from "@core/platform/TrackerProviderKind";
import {
  providerCapabilityOrder,
  type DegradedCapabilityStatus,
  type ProviderCapabilityName
} from "./DegradedCapability";

export type ProviderHealthStatus = "healthy" | "degraded" | "unavailable";

export type ProviderHealthFailureKind =
  | "auth-scope"
  | "manifest-domain"
  | "rate-limit"
  | "network"
  | "content-schema-drift"
  | "provider-outage";

export type ProviderHealthFailureSource =
  | "adapter"
  | "local-setup"
  | "provider-api"
  | "runtime-probe";

export interface ProviderHealthFailure {
  readonly kind: ProviderHealthFailureKind;
  readonly affectedCapabilities?: readonly ProviderCapabilityName[];
  readonly message?: string;
  readonly retryAfterSeconds?: number;
  readonly source?: ProviderHealthFailureSource;
}

export interface ProviderHealthFailureDefinition {
  readonly badgeLabel: string;
  readonly capabilityStatus: DegradedCapabilityStatus;
  readonly defaultMessage: string;
  readonly healthStatus: Exclude<ProviderHealthStatus, "healthy">;
}

export interface ProviderHealthDegradedCapability {
  readonly capability: ProviderCapabilityName;
  readonly messages: readonly string[];
  readonly reasonCodes: readonly ProviderHealthFailureKind[];
  readonly retryAfterSeconds?: number;
  readonly status: DegradedCapabilityStatus;
}

export interface ProviderHealthSnapshot {
  readonly checkedAt: string;
  readonly degradedCapabilities: readonly ProviderHealthDegradedCapability[];
  readonly failures: readonly ProviderHealthFailure[];
  readonly provider: PlatformProviderKind;
  readonly providerLabel: string;
  readonly status: ProviderHealthStatus;
  readonly summary: string;
}

export interface BuildProviderHealthSnapshotRequest {
  readonly checkedAt?: Date | string;
  readonly capabilities?: Partial<PlatformCapabilityFlags> | readonly ProviderCapabilityName[];
  readonly failures?: readonly ProviderHealthFailure[];
  readonly provider: PlatformProviderKind;
}

export const providerHealthFailureDefinitions: Record<
  ProviderHealthFailureKind,
  ProviderHealthFailureDefinition
> = {
  "auth-scope": {
    badgeLabel: "Auth required",
    capabilityStatus: "unavailable",
    defaultMessage: "Provider credentials are missing, expired, or missing required scopes.",
    healthStatus: "unavailable"
  },
  "manifest-domain": {
    badgeLabel: "Manifest blocked",
    capabilityStatus: "unavailable",
    defaultMessage: "The plugin manifest does not allow the provider API domain.",
    healthStatus: "unavailable"
  },
  "rate-limit": {
    badgeLabel: "Rate limited",
    capabilityStatus: "degraded",
    defaultMessage: "The provider is temporarily rate limiting requests.",
    healthStatus: "degraded"
  },
  network: {
    badgeLabel: "Network issue",
    capabilityStatus: "degraded",
    defaultMessage: "The provider API cannot be reached reliably from the current runtime.",
    healthStatus: "degraded"
  },
  "content-schema-drift": {
    badgeLabel: "Schema changed",
    capabilityStatus: "degraded",
    defaultMessage: "Provider content or schema no longer matches the saved mapping.",
    healthStatus: "degraded"
  },
  "provider-outage": {
    badgeLabel: "Provider outage",
    capabilityStatus: "unavailable",
    defaultMessage: "The provider API is unavailable or reporting an active outage.",
    healthStatus: "unavailable"
  }
};

export const buildProviderHealthSnapshot = ({
  capabilities,
  checkedAt = new Date(),
  failures = [],
  provider
}: BuildProviderHealthSnapshotRequest): ProviderHealthSnapshot => {
  const providerLabel = platformProviderCatalog[provider].label;
  const capabilityNames = capabilityNamesFor(provider, capabilities);
  const degradedCapabilities = capabilityNames
    .map((capability) => buildCapabilityHealth(capability, failures))
    .filter((capability): capability is ProviderHealthDegradedCapability => capability !== null);
  const status = snapshotStatusFor(failures, degradedCapabilities);

  return {
    checkedAt: normalizeCheckedAt(checkedAt),
    degradedCapabilities,
    failures,
    provider,
    providerLabel,
    status,
    summary: summaryFor(providerLabel, status, failures)
  };
};

const buildCapabilityHealth = (
  capability: ProviderCapabilityName,
  failures: readonly ProviderHealthFailure[]
): ProviderHealthDegradedCapability | null => {
  const affectingFailures = failures.filter((failure) => affectsCapability(failure, capability));
  if (affectingFailures.length === 0) {
    return null;
  }

  const reasonCodes = affectingFailures.map((failure) => failure.kind);
  const status = statusForFailures(reasonCodes);
  const retryAfterSeconds = retryAfterFor(affectingFailures);

  return {
    capability,
    messages: affectingFailures.map(
      (failure) =>
        failure.message ?? providerHealthFailureDefinitions[failure.kind].defaultMessage
    ),
    reasonCodes,
    ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
    status
  };
};

const affectsCapability = (
  failure: ProviderHealthFailure,
  capability: ProviderCapabilityName
): boolean => {
  if (failure.affectedCapabilities) {
    return failure.affectedCapabilities.includes(capability);
  }

  return true;
};

const statusForFailures = (
  reasonCodes: readonly ProviderHealthFailureKind[]
): DegradedCapabilityStatus =>
  reasonCodes.some(
    (kind) => providerHealthFailureDefinitions[kind].capabilityStatus === "unavailable"
  )
    ? "unavailable"
    : "degraded";

const snapshotStatusFor = (
  failures: readonly ProviderHealthFailure[],
  degradedCapabilities: readonly ProviderHealthDegradedCapability[]
): ProviderHealthStatus => {
  if (failures.length === 0) {
    return "healthy";
  }

  if (
    degradedCapabilities.some((capability) => capability.status === "unavailable") ||
    failures.some(
      (failure) => providerHealthFailureDefinitions[failure.kind].healthStatus === "unavailable"
    )
  ) {
    return "unavailable";
  }

  return "degraded";
};

const capabilityNamesFor = (
  provider: PlatformProviderKind,
  capabilities: BuildProviderHealthSnapshotRequest["capabilities"]
): readonly ProviderCapabilityName[] => {
  if (isCapabilityList(capabilities)) {
    return providerCapabilityOrder.filter((capability) => capabilities.includes(capability));
  }

  const flags = capabilities ?? platformProviderCatalog[provider].implementedCapabilities;
  return providerCapabilityOrder.filter((capability) => flags[capability] === true);
};

const isCapabilityList = (
  capabilities: BuildProviderHealthSnapshotRequest["capabilities"]
): capabilities is readonly ProviderCapabilityName[] => Array.isArray(capabilities);

const retryAfterFor = (
  failures: readonly ProviderHealthFailure[]
): number | undefined => {
  const retrySeconds = failures
    .map((failure) => failure.retryAfterSeconds)
    .filter((value): value is number => value !== undefined);

  return retrySeconds.length === 0 ? undefined : Math.max(...retrySeconds);
};

const summaryFor = (
  providerLabel: string,
  status: ProviderHealthStatus,
  failures: readonly ProviderHealthFailure[]
): string => {
  if (status === "healthy") {
    return `${providerLabel} is healthy.`;
  }

  const reasonLabels = unique(
    failures.map((failure) => providerHealthFailureDefinitions[failure.kind].badgeLabel)
  );

  if (status === "unavailable") {
    return `${providerLabel} is unavailable: ${reasonLabels.join(", ")}.`;
  }

  return `${providerLabel} is degraded: ${reasonLabels.join(", ")}.`;
};

const normalizeCheckedAt = (checkedAt: Date | string): string =>
  checkedAt instanceof Date ? checkedAt.toISOString() : checkedAt;

const unique = <T>(values: readonly T[]): readonly T[] => [...new Set(values)];
