import { describe, expect, it } from "vitest";
import { platformProviderCatalog } from "@core/platform/TrackerProviderKind";
import {
  backendDeepNativeCapabilities,
  backendDeepNativeRolloutSpecs,
  type BackendDeepNativeCapability
} from "./backend-deep-native-rollout-specs";

const specKey = (provider: string, capability: BackendDeepNativeCapability): string =>
  `${provider}:${capability}`;

const expectedProviderKeys = (): readonly string[] =>
  Object.values(platformProviderCatalog)
    .filter((metadata) => metadata.kind !== "none")
    .flatMap((metadata) =>
      backendDeepNativeCapabilities.map((capability) => specKey(metadata.kind, capability))
    )
    .sort();

describe("backend-enabled deep native rollout specs", () => {
  it("tracks backend-only deep-native work for every cataloged provider", () => {
    const actual = backendDeepNativeRolloutSpecs
      .map((spec) => specKey(spec.provider, spec.capability))
      .sort();

    expect(actual).toEqual(expectedProviderKeys());
  });

  it("defines backend ports and fixtures before a backend capability can be activated", () => {
    const incompleteSpecs = backendDeepNativeRolloutSpecs.flatMap((spec) => {
      const missingPorts = spec.backendPorts.length === 0;
      const missingFixtures = spec.requiredFixtureCases.length < 5;
      const missingNotes = spec.notes.length === 0;

      return missingPorts || missingFixtures || missingNotes
        ? [
            {
              capability: spec.capability,
              missingFixtures,
              missingNotes,
              missingPorts,
              provider: spec.provider
            }
          ]
        : [];
    });

    expect(incompleteSpecs).toEqual([]);
  });

  it("keeps backend-only work distinct from plugin-only implemented depth", () => {
    const missingBackendGuardrails = Object.values(platformProviderCatalog)
      .filter(
        (metadata) =>
          metadata.kind !== "none" &&
          metadata.backendFreeTargetDepth === "deep-native-plugin" &&
          metadata.nativeCapabilityGaps.length === 0
      )
      .flatMap((metadata) =>
        backendDeepNativeCapabilities.flatMap((capability) =>
          backendDeepNativeRolloutSpecs.some(
            (spec) => spec.provider === metadata.kind && spec.capability === capability
          )
            ? []
            : [`${metadata.kind}:${capability}`]
        )
      );

    expect(missingBackendGuardrails).toEqual([]);
  });

  it("covers backend-assisted diagnostics for provider setup and permission analysis", () => {
    const diagnosticCapabilities: readonly BackendDeepNativeCapability[] = [
      "shared-diagnostics",
      "permission-scope-auditor",
      "safe-write-probe-broker",
      "scheduled-connection-health",
      "backend-observability"
    ];
    const providers = Object.values(platformProviderCatalog)
      .filter((metadata) => metadata.kind !== "none")
      .map((metadata) => metadata.kind);

    for (const provider of providers) {
      for (const capability of diagnosticCapabilities) {
        expect(
          backendDeepNativeRolloutSpecs.some(
            (spec) => spec.provider === provider && spec.capability === capability
          )
        ).toBe(true);
      }
    }
  });

  describe("future backend deep-native activation todos", () => {
    backendDeepNativeRolloutSpecs.forEach((spec) => {
      it.todo(
        `${spec.provider} ${spec.capability}: add backend ports ${spec.backendPorts.join(
          ", "
        )}, fixtures, tenant-safe implementation, and capability-specific docs`
      );
    });
  });
});
