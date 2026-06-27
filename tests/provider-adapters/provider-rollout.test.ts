import { describe, expect, it } from "vitest";
import { platformProviderCatalog } from "@core/platform/TrackerProviderKind";
import { providerRolloutSpecs, type ProviderRolloutCapability } from "./provider-rollout-specs";

interface NativeCapabilityGap {
  readonly provider: string;
  readonly nativeGapCategory: string;
}

const requiredFixtureCasesByCapability: Record<ProviderRolloutCapability, readonly string[]> = {
  "design-spec-push": [
    "spec-publish-success",
    "attachment-upload",
    "rich-text-body",
    "auth-failure",
    "rate-limit"
  ],
  "documentation-native-metadata": [
    "page-hierarchy",
    "search-result",
    "attachment",
    "version-history",
    "permission-denied"
  ],
  "documentation-publishing": [
    "publish-success",
    "update-existing",
    "auth-failure",
    "rate-limit"
  ],
  "handoff-status-push": [
    "status-success",
    "field-missing",
    "workflow-transition-denied",
    "auth-failure",
    "rate-limit"
  ],
  "issue-comment-write": [
    "comment-success",
    "comment-update",
    "permission-denied",
    "auth-failure",
    "rate-limit"
  ],
  "issue-item-read": [
  "success",
  "empty-result",
  "pagination",
  "auth-failure",
  "rate-limit"
  ],
  "issue-native-metadata": [
    "custom-fields",
    "workflow-state",
    "hierarchy",
    "missing-native-field",
    "auth-failure"
  ],
  "source-control-linkage": [
    "pull-request",
    "commit",
    "branch",
    "linked-branch",
    "rate-limit"
  ],
  "source-control-native-metadata": [
    "review-check",
    "branch-policy",
    "build-status",
    "code-owner",
    "permission-denied"
  ]
};

type RolloutSpecWithNativeGap = (typeof providerRolloutSpecs)[number] & {
  readonly nativeGapCategory?: string;
};

const rolloutKey = (gap: NativeCapabilityGap): string =>
  `${gap.provider}:${gap.nativeGapCategory}`;

const expectedNativeCapabilityGaps = (): readonly NativeCapabilityGap[] =>
  Object.values(platformProviderCatalog).flatMap((metadata) =>
    metadata.nativeCapabilityGaps.map((nativeGapCategory) => ({
      provider: metadata.kind,
      nativeGapCategory
    }))
  );

describe("provider adapter rollout specs", () => {
  it("tracks every remaining cataloged native capability gap", () => {
    const expected = expectedNativeCapabilityGaps().map(rolloutKey).sort();
    const actual = (providerRolloutSpecs as readonly RolloutSpecWithNativeGap[])
      .map((spec) =>
        rolloutKey({ provider: spec.provider, nativeGapCategory: spec.nativeGapCategory ?? "" })
      )
      .sort();

    expect(actual).toEqual(expected);
  });

  it("keeps rollout specs tied to unsupported catalog native gaps", () => {
    const invalidSpecs = providerRolloutSpecs.flatMap((spec) => {
      const metadata = platformProviderCatalog[spec.provider];
      const nativeGapCategory = (spec as RolloutSpecWithNativeGap).nativeGapCategory;

      return !nativeGapCategory || !metadata.nativeCapabilityGaps.includes(nativeGapCategory)
        ? [`${spec.provider}:${spec.capability}:${nativeGapCategory ?? "missing-gap-category"}`]
        : [];
    });

    expect(invalidSpecs).toEqual([]);
  });

  it("defines the fixture contract needed before a future adapter can be activated", () => {
    const incompleteSpecs = providerRolloutSpecs.flatMap((spec) => {
      const required = requiredFixtureCasesByCapability[spec.capability] ?? [];
      const missingFixtures = required.filter(
        (fixture) => !spec.requiredFixtureCases.includes(fixture)
      );
      const unknownCapability = required.length === 0;
      const missingDocs = spec.officialDocs.length === 0;
      const missingAdapterName = spec.adapterClassName.length === 0;

      return missingFixtures.length > 0 || missingDocs || missingAdapterName || unknownCapability
        ? [
            {
              provider: spec.provider,
              capability: spec.capability,
              missingFixtures,
              unknownCapability,
              missingDocs,
              missingAdapterName
            }
          ]
        : [];
    });

    expect(incompleteSpecs).toEqual([]);
  });

  it("groups future adapters into explicit rollout batches", () => {
    const missingBatches = providerRolloutSpecs.flatMap((spec) =>
      spec.batch ? [] : [`${spec.provider}:${spec.capability}`]
    );

    expect(missingBatches).toEqual([]);
  });

  describe("future adapter activation todos", () => {
    if (providerRolloutSpecs.length === 0) {
      it("has no remaining future adapter activation todos", () => {
        expect(providerRolloutSpecs).toEqual([]);
      });
    } else {
      providerRolloutSpecs.forEach((spec) => {
        it.todo(
          `${spec.provider} ${spec.capability}: add official DTO fixtures, implement ${spec.adapterClassName}, register, and flip implementedCapabilities`
        );
      });
    }
  });
});
