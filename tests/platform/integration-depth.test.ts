import { describe, expect, it } from "vitest";
import {
  platformIntegrationDepthRank,
  platformProviderCatalog
} from "@core/platform/TrackerProviderKind";

describe("platform integration depth", () => {
  it("tracks current depth separately from the backend-free deep-native target", () => {
    expect(platformProviderCatalog["azure-devops"].implementedDepth).toBe("collaborative-live");
    expect(platformProviderCatalog.wrike.implementedDepth).toBe("collaborative-live");
    expect(platformProviderCatalog.wrike.nativeCapabilityGaps).toContain(
      "Native design-spec or attachment push."
    );
    expect(platformProviderCatalog.notion.implementedDepth).toBe("collaborative-live");
    expect(platformProviderCatalog.none.implementedDepth).toBe("none");

    expect(platformProviderCatalog["azure-devops"].backendFreeTargetDepth).toBe(
      "deep-native-plugin"
    );
    expect(platformProviderCatalog.wrike.backendFreeTargetDepth).toBe("deep-native-plugin");
    expect(platformProviderCatalog.none.backendFreeTargetDepth).toBe("none");
  });

  it("never claims current implementation depth above the backend-free target", () => {
    Object.values(platformProviderCatalog).forEach((metadata) => {
      expect(
        platformIntegrationDepthRank[metadata.implementedDepth],
        `${metadata.kind} implemented depth should not exceed its backend-free target`
      ).toBeLessThanOrEqual(platformIntegrationDepthRank[metadata.backendFreeTargetDepth]);
    });
  });

  it("keeps native capability gaps visible until a provider reaches its target depth", () => {
    const missingGapProviders: string[] = [];
    const unexpectedGapProviders: string[] = [];

    Object.values(platformProviderCatalog).forEach((metadata) => {
      const isBelowTarget =
        platformIntegrationDepthRank[metadata.implementedDepth] <
        platformIntegrationDepthRank[metadata.backendFreeTargetDepth];

      if (isBelowTarget) {
        if (metadata.nativeCapabilityGaps.length === 0) {
          missingGapProviders.push(metadata.kind);
        }
        return;
      }

      if (metadata.nativeCapabilityGaps.length > 0) {
        unexpectedGapProviders.push(metadata.kind);
      }
    });

    expect(missingGapProviders).toEqual([]);
    expect(unexpectedGapProviders).toEqual([]);
  });
});
