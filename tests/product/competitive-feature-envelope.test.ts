import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import {
  backendFreeEnvelopeCandidates,
  backendRoadmapCapabilities,
  competitorFeatureCoverage,
  domainImplementedCapabilities,
  featureEnvelopeAvailabilityCategories,
  featureEnvelopeAvailabilityGroups,
  featureEnvelopeCapabilities,
  figOpsNativeDifferentiators,
  pluginProductizedCapabilities
} from "@core/product/CompetitiveFeatureEnvelope";
import { productizedFeatureEvidence } from "@core/product/CompetitiveFeatureEvidence";

const readWorkspaceFile = (path: string): string => readFileSync(path, "utf8");

describe("competitive feature envelope", () => {
  it("classifies every Tokens Studio and Anima capability into the FigOps envelope", () => {
    const tokensCoverage = competitorFeatureCoverage("tokens-studio");
    const animaCoverage = competitorFeatureCoverage("anima");

    expect(tokensCoverage.map((capability) => capability.id)).toEqual([
      "design-token-extraction",
      "style-dictionary-token-output",
      "token-set-management",
      "theme-matrix",
      "token-inspector",
      "token-remapping",
      "living-token-documentation",
      "token-sync-review",
      "remote-token-storage",
      "branch-and-pr-token-workflow",
      "style-dictionary-transform-pipeline"
    ]);
    expect(animaCoverage.map((capability) => capability.id)).toEqual([
      "selection-code-snippets",
      "framework-and-style-targets",
      "ui-library-code-targets",
      "responsive-readiness",
      "breakpoint-frame-mapping",
      "multi-screen-import-envelope",
      "component-map-and-matching",
      "implementation-comparison",
      "code-package-export",
      "repo-code-injection",
      "hosted-preview-and-playground",
      "ai-assisted-code-personalization"
    ]);

    expect([...tokensCoverage, ...animaCoverage]).not.toContainEqual(
      expect.objectContaining({ figOpsStage: "unclassified" })
    );
  });

  it("keeps backend-required or companion-required ideas out of the backend-free next list", () => {
    expect(backendFreeEnvelopeCandidates()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "code-connect-component-contracts" }),
        expect.objectContaining({ id: "handoff-lifecycle-status" }),
        expect.objectContaining({ id: "layer-tagging-interaction-readiness" }),
        expect.objectContaining({ id: "storybook-live-implementation-preview" }),
        expect.objectContaining({ id: "token-inspector" }),
        expect.objectContaining({ id: "token-sync-review" }),
        expect.objectContaining({ id: "breakpoint-frame-mapping" }),
        expect.objectContaining({ id: "ui-library-code-targets" })
      ])
    );
    expect(backendFreeEnvelopeCandidates()).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "repo-code-injection" }),
        expect.objectContaining({ id: "hosted-preview-and-playground" }),
        expect.objectContaining({ id: "code-connect-cli-publishing" }),
        expect.objectContaining({ id: "ci-visual-regression" }),
        expect.objectContaining({ id: "ai-assisted-code-personalization" })
      ])
    );
    expect(backendRoadmapCapabilities()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "repo-code-injection" }),
        expect.objectContaining({ id: "hosted-preview-and-playground" }),
        expect.objectContaining({ id: "managed-token-delivery-pipelines" }),
        expect.objectContaining({ id: "production-component-source-of-truth" }),
        expect.objectContaining({ id: "ai-assisted-code-personalization" })
      ])
    );
  });

  it("tracks additional competitor families worth borrowing from", () => {
    expect(competitorFeatureCoverage("figma-dev-mode").map((capability) => capability.id)).toEqual([
      "code-connect-component-contracts",
      "code-connect-cli-publishing",
      "component-playground-variants",
      "handoff-lifecycle-status",
      "design-change-version-compare"
    ]);

    const builderCoverage = competitorFeatureCoverage("builder-visual-copilot").map(
      (capability) => capability.id
    );
    expect(builderCoverage).toHaveLength(4);
    expect(builderCoverage).toEqual(
      expect.arrayContaining([
        "component-map-and-matching",
        "team-code-instructions",
        "repo-code-injection",
        "ai-assisted-code-personalization"
      ])
    );

    const locofyCoverage = competitorFeatureCoverage("locofy").map((capability) => capability.id);
    expect(locofyCoverage).toHaveLength(5);
    expect(locofyCoverage).toEqual(
      expect.arrayContaining([
        "layer-tagging-interaction-readiness",
        "responsive-readiness",
        "framework-and-style-targets",
        "code-package-export",
        "developer-workflow-extensions"
      ])
    );

    expect(competitorFeatureCoverage("storybook-chromatic").map((capability) => capability.id)).toEqual([
      "storybook-live-implementation-preview",
      "storybook-figma-variant-linking",
      "visual-qa-baseline-approval",
      "ci-visual-regression"
    ]);
  });

  it("keeps site-builder and full design-tool replacement ideas out of FigOps scope", () => {
    expect(featureEnvelopeCapabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "full-site-builder-export",
          figOpsStage: "out-of-scope"
        })
      ])
    );
  });

  it("preserves FigOps-native differentiators while enveloping adjacent product features", () => {
    expect(figOpsNativeDifferentiators().map((capability) => capability.id)).toEqual([
      "hybrid-provider-handoff",
      "provider-health-and-outbox",
      "visual-qa-feedback-loop",
      "local-audit-and-handoff-history",
      "provider-catalog-and-drift-checks"
    ]);

    expect(featureEnvelopeCapabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "selection-code-snippets",
          figOpsStage: "implemented"
        }),
        expect.objectContaining({
          id: "style-dictionary-token-output",
          figOpsStage: "implemented"
        }),
        expect.objectContaining({
          id: "remote-token-storage",
          figOpsStage: "backend-roadmap"
        })
      ])
    );
  });

  it("separates tested domain primitives from productized plugin workflows", () => {
    expect(pluginProductizedCapabilities().map((capability) => capability.id)).toEqual(
      expect.arrayContaining([
        "selection-code-snippets",
        "framework-and-style-targets",
        "ui-library-code-targets",
        "token-set-management",
        "theme-matrix",
        "token-inspector",
        "token-sync-review",
        "branch-and-pr-token-workflow",
        "style-dictionary-transform-pipeline",
        "responsive-readiness",
        "breakpoint-frame-mapping",
        "component-map-and-matching",
        "code-package-export",
        "code-connect-component-contracts",
        "component-playground-variants",
        "handoff-lifecycle-status",
        "team-code-instructions",
        "layer-tagging-interaction-readiness",
        "storybook-figma-variant-linking",
        "visual-qa-baseline-approval",
        "storybook-live-implementation-preview",
        "token-delivery-pipeline-profiles",
        "living-token-documentation",
        "design-system-doc-status-and-releases",
        "token-remapping",
        "multi-screen-import-envelope",
        "design-change-version-compare",
        "implementation-comparison",
        "hybrid-provider-handoff",
        "provider-health-and-outbox",
        "visual-qa-feedback-loop"
      ])
    );
    expect(domainImplementedCapabilities().map((capability) => capability.id)).toEqual(
      []
    );

    expect(domainImplementedCapabilities()).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "selection-code-snippets" })])
    );
    expect(domainImplementedCapabilities()).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "token-inspector" })])
    );
  });

  it("makes every availability category available as a complete grouping", () => {
    expect(featureEnvelopeAvailabilityCategories).toEqual([
      "planned-plugin-local",
      "domain-implemented",
      "plugin-productized",
      "backend-or-companion",
      "out-of-scope"
    ]);

    const groups = featureEnvelopeAvailabilityGroups();
    const groupedIds = new Set(Object.values(groups).flat().map((capability) => capability.id));

    expect(groupedIds.size).toBe(featureEnvelopeCapabilities.length);
    expect(groups["planned-plugin-local"]).toEqual([]);
    expect(groups["backend-or-companion"]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "repo-code-injection" }),
        expect.objectContaining({ id: "code-connect-cli-publishing" }),
        expect.objectContaining({ id: "ci-visual-regression" })
      ])
    );
    expect(groups["out-of-scope"]).toEqual([
      expect.objectContaining({ id: "full-site-builder-export" })
    ]);
  });

  it("documents every modeled capability in the competitive feature envelope doc", () => {
    const doc = readWorkspaceFile("docs/competitive-feature-envelope.md");

    for (const capability of featureEnvelopeCapabilities) {
      expect(doc, `${capability.id} should be documented`).toContain(capability.id);
    }
  });

  it("requires item-level evidence for every plugin-productized capability", () => {
    const productizedIds = pluginProductizedCapabilities()
      .map((capability) => capability.id)
      .sort();

    expect(Object.keys(productizedFeatureEvidence).sort()).toEqual(productizedIds);

    for (const capability of pluginProductizedCapabilities()) {
      const references = productizedFeatureEvidence[capability.id] ?? [];
      const hasTestEvidence = references.some((reference) => reference.path.startsWith("tests/"));

      expect(
        references.length,
        `${capability.id} needs item-level evidence references`
      ).toBeGreaterThan(0);
      expect(hasTestEvidence, `${capability.id} needs test evidence`).toBe(true);

      for (const reference of references) {
        expect(existsSync(reference.path), `${capability.id} evidence missing ${reference.path}`).toBe(
          true
        );
        const source = readWorkspaceFile(reference.path);

        for (const term of reference.terms) {
          expect(
            source,
            `${capability.id} evidence ${reference.path} should mention ${term}`
          ).toContain(term);
        }
      }
    }
  });

  it("keeps deferred competitive capabilities explicitly classified", () => {
    const deferred = featureEnvelopeAvailabilityGroups()["backend-or-companion"];
    const outOfScope = featureEnvelopeAvailabilityGroups()["out-of-scope"];

    for (const capability of deferred) {
      expect(
        capability.requiresBackend || capability.requiresCompanionApp,
        `${capability.id} must be backend-only or companion-app deferred`
      ).toBe(true);
      expect(capability.roadmapNote, `${capability.id} needs a roadmap note`).toBeTruthy();
    }

    for (const capability of outOfScope) {
      expect(capability.figOpsStage).toBe("out-of-scope");
      expect(capability.roadmapNote, `${capability.id} needs an out-of-scope rationale`).toBeTruthy();
    }
  });
});
