import {
  platformProviderCatalog,
  type PlatformProviderKind,
  type PlatformRole
} from "@core/platform/TrackerProviderKind";
import {
  backendDeepNativeCapabilityDefinitions,
  providerBackendDeepNativeCapabilityIds,
  type BackendDeepNativeCapabilityId
} from "@core/platform/BackendDeepNativeCapabilities";

export type BackendDeepNativeCapability = BackendDeepNativeCapabilityId;

export interface BackendDeepNativeRolloutSpec {
  readonly provider: Exclude<PlatformProviderKind, "none">;
  readonly providerFamily: string;
  readonly roles: readonly PlatformRole[];
  readonly capability: BackendDeepNativeCapability;
  readonly backendPorts: readonly string[];
  readonly requiredFixtureCases: readonly string[];
  readonly notes: readonly string[];
}

const definitionsById = new Map(
  backendDeepNativeCapabilityDefinitions.map((definition) => [definition.id, definition])
);

export const backendDeepNativeRolloutSpecs: readonly BackendDeepNativeRolloutSpec[] =
  Object.values(platformProviderCatalog)
    .filter((metadata): metadata is typeof metadata & { readonly kind: Exclude<PlatformProviderKind, "none"> } =>
      metadata.kind !== "none"
    )
    .flatMap((metadata) =>
      providerBackendDeepNativeCapabilityIds.map((capability) => {
        const definition = definitionsById.get(capability);

        if (!definition) {
          throw new Error(`Missing backend capability definition: ${capability}`);
        }

        return {
          provider: metadata.kind,
          providerFamily: metadata.family,
          roles: metadata.roles,
          capability,
          backendPorts: definition.backendPorts,
          requiredFixtureCases: definition.requiredFixtureCases,
          notes: definition.notes
        };
      })
    );

export const backendDeepNativeCapabilities = providerBackendDeepNativeCapabilityIds;
