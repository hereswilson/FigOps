import { describe, expect, it } from "vitest";
import type { ComponentMap } from "@core/codegen/ComponentMap";
import type { SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import {
  DefaultCompilerFactory,
  buildDesignAst
} from "@modules/code-generation";
import {
  buildArtifactBundle,
  buildComponentContract,
  buildComponentContracts,
  buildGenerationProfile,
  buildPublishReview,
  buildThemeModeCoverage,
  buildTokenDeliveryProfile,
  buildTokenRemapIntent,
  buildTokenSetSummary,
  buildTokenSyncReview,
  inspectDesignTokens,
  scoreDesignReadiness
} from "@modules/code-generation/Domain/CompetitiveHandoffFeatures";
import {
  BuildArtifactBundleUseCase,
  BuildTokenInspectionReadModelUseCase
} from "@modules/code-generation/Application/BuildTokenInspectionReadModelUseCase";
import type { ImplementationAst } from "@modules/implementation-intake";

const componentMap: ComponentMap = {
  entries: [
    {
      figmaComponentName: "Primary Button",
      targetComponentName: "Button",
      framework: "reactJsx",
      defaultProps: { variant: "primary" },
      imports: ["import { Button } from \"@/components/ui/button\";"]
    }
  ]
};

const snapshot: SelectionSnapshot = {
  selectedNodeIds: ["checkout"],
  nodes: [
    {
      id: "checkout",
      name: "Checkout Desktop",
      type: "FRAME",
      layoutMode: "HORIZONTAL",
      itemSpacing: 16,
      boundVariables: { itemSpacing: "space.400" },
      children: [
        {
          id: "button",
          name: "Primary Button",
          type: "INSTANCE",
          componentName: "Primary Button",
          boundVariables: { fills: "color.action.primary" },
          fills: [{ type: "SOLID", color: { r: 0, g: 0.2, b: 1 } }],
          componentProperties: {
            Variant: { type: "VARIANT", value: "Primary" },
            Disabled: { type: "BOOLEAN", value: false },
            Label: { type: "TEXT", value: "Pay now" }
          }
        },
        {
          id: "copy",
          name: "Helper Copy",
          type: "TEXT",
          text: "Secure checkout",
          fills: [{ type: "SOLID", color: { r: 0.1, g: 0.1, b: 0.1 } }]
        }
      ]
    }
  ]
};

const implementationAst: ImplementationAst = {
  sourceId: "storybook:checkout",
  components: [
    {
      id: "impl-button",
      name: "Button",
      props: { variant: "secondary", disabled: false, label: "Pay now" },
      tokens: [{ property: "fills", name: "color.action.secondary", value: "#0033ff" }]
    }
  ]
};

describe("competitive backend-free code-generation features", () => {
  it("inspects selected-node and deep-child tokens with fallbacks and implementation mismatch state", () => {
    const ast = buildDesignAst(snapshot, componentMap);

    expect(inspectDesignTokens(ast, { implementationAst })).toMatchObject({
      selectedNodeIds: ["checkout"],
      summary: {
        totalReferences: 2,
        missingTokenWarnings: 1,
        implementationMismatches: 1
      },
      references: [
        {
          nodeId: "checkout",
          nodeName: "Checkout Desktop",
          property: "itemSpacing",
          tokenName: "space.400",
          fallbackValue: "16",
          depth: 0,
          implementationStatus: "not-compared"
        },
        {
          nodeId: "button",
          nodeName: "Primary Button",
          property: "fills",
          tokenName: "color.action.primary",
          fallbackValue: "#0033ff",
          depth: 1,
          implementationStatus: "mismatch",
          implementationValue: "#0033ff"
        }
      ]
    });
  });

  it("exposes token inspection through an Application use case", () => {
    const ast = buildDesignAst(snapshot, componentMap);
    const useCase = new BuildTokenInspectionReadModelUseCase();

    expect(useCase.execute({ designAst: ast, implementationAst }).summary.implementationMismatches).toBe(1);
  });

  it("builds a token sync review with summary, diff, raw payload, provider target, note, and outbox draft", () => {
    expect(
      buildTokenSyncReview({
        artifactName: "checkout-tokens",
        providerTarget: { provider: "confluence", destination: "Design System / Checkout" },
        before: { "color.action.primary": "#0055ff" },
        after: { "color.action.primary": "#0033ff", "space.400": "16px" },
        note: "figops(tokens): review checkout token drift"
      })
    ).toMatchObject({
      summary: "2 token changes for checkout-tokens targeting confluence.",
      diff: [
        {
          token: "color.action.primary",
          before: "#0055ff",
          after: "#0033ff",
          kind: "changed"
        },
        {
          token: "space.400",
          after: "16px",
          kind: "added"
        }
      ],
      rawPayload: {
        "color.action.primary": "#0033ff",
        "space.400": "16px"
      },
      commitNote: "figops(tokens): review checkout token drift",
      outboxDraft: {
        operation: "publish-token-sync-review",
        payload: {
          artifactName: "checkout-tokens",
          provider: "confluence"
        }
      }
    });
  });

  it("builds generic publish reviews for snippets, specs, comments, docs, and branch-targeted artifacts", () => {
    expect(
      buildPublishReview({
        artifactName: "checkout-handoff",
        artifactKind: "design-spec",
        providerTarget: {
          provider: "github",
          destination: "acme/web",
          branch: "feature/checkout",
          pullRequestId: "42"
        },
        before: "old spec",
        after: "new spec",
        rawPayload: { markdown: "new spec" },
        note: "figops(spec): update checkout handoff"
      })
    ).toMatchObject({
      summary: "design-spec checkout-handoff targets github acme/web on feature/checkout PR 42.",
      diff: [{ kind: "changed", path: "body", before: "old spec", after: "new spec" }],
      commitNote: "figops(spec): update checkout handoff",
      outboxDraft: {
        operation: "publish-design-spec-review",
        payload: {
          artifactKind: "design-spec",
          branch: "feature/checkout",
          pullRequestId: "42"
        }
      }
    });
  });

  it("builds Code Connect-like component contracts from component-map metadata", () => {
    const ast = buildDesignAst(snapshot, componentMap);

    expect(
      buildComponentContract({
        designAst: ast,
        componentMap,
        figmaComponentName: "Primary Button",
        sourceEvidence: ["storybook:checkout/Button"]
      })
    ).toMatchObject({
      figmaComponentName: "Primary Button",
      targetComponentName: "Button",
      framework: "reactJsx",
      imports: ["import { Button } from \"@/components/ui/button\";"],
      props: {
        disabled: false,
        label: "Pay now",
        variant: "primary"
      },
      variants: [{ name: "Variant", value: "Primary" }],
      snippets: [
        {
          language: "tsx",
          code: "<Button variant=\"primary\" disabled={false} label=\"Pay now\" />"
        }
      ],
      sourceEvidence: ["storybook:checkout/Button"]
    });
  });

  it("builds component contracts with one design-tree walk for large handoff batches", () => {
    const observed = observedContractDesignAst(40);
    const contracts = buildComponentContracts({
      designAst: observed.ast,
      componentMap: observedContractMap(40)
    });

    expect(contracts).toHaveLength(40);
    expect(contracts[39]).toMatchObject({
      figmaComponentName: "Observed Contract 39",
      targetComponentName: "ObservedTarget39",
      props: { index: 39, variant: "Primary" }
    });
    expect(observed.childAccessCount()).toBe(observed.nodeCount);
  });

  it("scores responsive, token, component-map, and interaction readiness", () => {
    const ast = buildDesignAst(snapshot, componentMap);

    expect(
      scoreDesignReadiness(ast, {
        breakpointFrames: [
          { nodeId: "mobile", breakpoint: "mobile", frameName: "Checkout Mobile" },
          { nodeId: "checkout", breakpoint: "desktop", frameName: "Checkout Desktop" }
        ],
        interactionTags: {
          button: {
            role: "button",
            actions: ["submit checkout"],
            states: ["disabled"],
            navigationTarget: "confirmation"
          }
        }
      })
    ).toMatchObject({
      score: 82,
      coverage: {
        breakpoints: ["desktop", "mobile"],
        mappedComponents: 1,
        totalComponents: 1,
        taggedInteractiveNodes: 1,
        tokenizedNodes: 2,
        totalTokenWarnings: 1
      },
      gaps: [
        {
          kind: "token",
          nodeId: "copy",
          message: "Helper Copy has visible styling without a bound design token."
        },
        {
          kind: "breakpoint",
          message: "No tablet breakpoint frame is linked."
        }
      ]
    });
  });

  it("scores readiness with one design-tree walk for tokenized component grids", () => {
    const observed = observedReadinessDesignAst(50);
    const readiness = scoreDesignReadiness(observed.ast, {
      breakpointFrames: [
        { nodeId: "readiness-mobile", breakpoint: "mobile", frameName: "Readiness Mobile" },
        { nodeId: "readiness-tablet", breakpoint: "tablet", frameName: "Readiness Tablet" },
        { nodeId: "readiness-desktop", breakpoint: "desktop", frameName: "Readiness Desktop" }
      ],
      interactionTags: {
        "readiness-component-0": { role: "button", actions: ["submit"] }
      }
    });

    expect(readiness.coverage.totalComponents).toBe(50);
    expect(readiness.coverage.tokenizedNodes).toBe(51);
    expect(observed.childAccessCount()).toBe(observed.nodeCount);
  });

  it("summarizes token sets, theme/mode coverage, and reviewed token remap intents", () => {
    const ast = buildDesignAst(snapshot, componentMap);

    expect(buildTokenSetSummary(ast, { handoffScope: "Checkout" })).toEqual({
      handoffScope: "Checkout",
      sets: [
        { name: "color", tokenCount: 1, nodeCount: 1 },
        { name: "space", tokenCount: 1, nodeCount: 1 }
      ]
    });

    expect(
      buildThemeModeCoverage({
        requiredModes: ["light", "dark"],
        tokenModes: {
          "color.action.primary": ["light"],
          "space.400": ["light", "dark"]
        }
      })
    ).toEqual({
      requiredModes: ["light", "dark"],
      coveredModes: ["dark", "light"],
      missing: [{ tokenName: "color.action.primary", modes: ["dark"] }],
      complete: false
    });

    expect(
      buildTokenRemapIntent({
        id: "remap-1",
        nodeId: "button",
        property: "fills",
        fromToken: "color.action.primary",
        toToken: "color.action.default",
        reason: "Implementation uses the default semantic token.",
        approved: false
      })
    ).toEqual({
      id: "remap-1",
      nodeId: "button",
      property: "fills",
      fromToken: "color.action.primary",
      toToken: "color.action.default",
      reason: "Implementation uses the default semantic token.",
      approved: false,
      destructiveCanvasRewrite: false
    });
  });

  it("creates team generation profiles, artifact bundles, and token delivery manifests", () => {
    const ast = buildDesignAst(snapshot, componentMap);
    const snippet = new DefaultCompilerFactory().getCompiler("mui").compile({
      framework: "mui",
      snapshot,
      componentMap,
      designAst: ast
    });
    const profile = buildGenerationProfile({
      id: "enterprise-react",
      framework: "mui",
      library: "MUI",
      importStyle: "named",
      accessibility: ["Buttons must keep accessible names."],
      tokenNaming: "dot"
    });

    expect(snippet).toMatchObject({
      framework: "mui",
      imports: ["import Button from \"@mui/material/Button\";"]
    });
    expect(snippet.code).toContain("<Button variant=\"primary\" disabled={false}>Pay now</Button>");
    expect(profile).toMatchObject({
      id: "enterprise-react",
      framework: "mui",
      library: "MUI",
      importStyle: "named",
      tokenNaming: "dot"
    });

    const bundle = buildArtifactBundle({
      id: "bundle-checkout",
      snippets: [snippet],
      designAst: ast,
      componentMap,
      handoff: { itemId: "123", status: "ready" },
      sourceControlTarget: { provider: "github", repository: "web", branch: "feature/checkout" }
    });

    expect(bundle.files.map((file) => file.kind)).toEqual([
      "snippet",
      "tokens",
      "component-map",
      "handoff-metadata"
    ]);

    expect(new BuildArtifactBundleUseCase().execute(bundle)).toEqual(bundle);

    expect(
      buildTokenDeliveryProfile({
        id: "tokens-to-docs-and-repo",
        tokenFile: "tokens/checkout.tokens.json",
        styleDictionary: {
          transforms: ["attribute/cti", "name/cti/kebab"],
          platforms: ["css", "ts"]
        },
        docsTarget: { provider: "confluence", pageId: "checkout" },
        sourceControlTarget: { provider: "github", repository: "web", branch: "feature/tokens" },
        reviewNote: "Reviewed by design systems."
      })
    ).toMatchObject({
      id: "tokens-to-docs-and-repo",
      tokenFile: "tokens/checkout.tokens.json",
      styleDictionary: {
        transforms: ["attribute/cti", "name/cti/kebab"]
      },
      docsTarget: { provider: "confluence", pageId: "checkout" },
      sourceControlTarget: { provider: "github", repository: "web", branch: "feature/tokens" }
    });
  });
});

const observedContractDesignAst = (
  componentCount: number
): {
  readonly ast: ReturnType<typeof buildDesignAst>;
  readonly childAccessCount: () => number;
  readonly nodeCount: number;
} => {
  let childAccesses = 0;
  const childNodes = Array.from({ length: componentCount }, (_, index) => ({
    id: `observed-contract-${index}`,
    kind: "component" as const,
    name: `Observed Contract ${index}`,
    sourceType: "INSTANCE",
    tokens: [],
    get children() {
      childAccesses += 1;
      return [];
    },
    component: {
      figmaComponentName: `Observed Contract ${index}`,
      targetComponentName: `ObservedTarget${index}`,
      variants: [{ name: "Variant", value: "Primary" }],
      props: { index }
    }
  }));

  return {
    ast: {
      sourceNodeIds: ["observed-contract-root", ...childNodes.map((node) => node.id)],
      warnings: [],
      roots: [
        {
          id: "observed-contract-root",
          kind: "layout" as const,
          name: "Observed Contract Root",
          sourceType: "FRAME",
          tokens: [],
          get children() {
            childAccesses += 1;
            return childNodes;
          },
          layout: {
            direction: "column" as const,
            gap: 12,
            padding: { top: 0, right: 0, bottom: 0, left: 0 }
          }
        }
      ]
    },
    childAccessCount: () => childAccesses,
    nodeCount: componentCount + 1
  };
};

const observedContractMap = (count: number): ComponentMap => ({
  entries: Array.from({ length: count }, (_, index) => ({
    figmaComponentName: `Observed Contract ${index}`,
    targetComponentName: `ObservedTarget${index}`,
    framework: "reactJsx" as const,
    defaultProps: { variant: "Primary" },
    imports: [`import { ObservedTarget${index} } from "./observed";`]
  }))
});

const observedReadinessDesignAst = (
  componentCount: number
): {
  readonly ast: ReturnType<typeof buildDesignAst>;
  readonly childAccessCount: () => number;
  readonly nodeCount: number;
} => {
  let childAccesses = 0;
  const childNodes = Array.from({ length: componentCount }, (_, index) => ({
    id: `readiness-component-${index}`,
    kind: "component" as const,
    name: index % 2 === 0 ? `Checkout Button ${index}` : `Checkout Link ${index}`,
    sourceType: "INSTANCE",
    tokens: [{ property: "fills", name: `color.readiness.${index}` }],
    get children() {
      childAccesses += 1;
      return [];
    },
    component: {
      figmaComponentName: `Readiness Component ${index}`,
      targetComponentName: index % 3 === 0 ? `ReadinessTarget${index}` : undefined
    }
  }));

  return {
    ast: {
      sourceNodeIds: ["readiness-root", ...childNodes.map((node) => node.id)],
      warnings: [],
      roots: [
        {
          id: "readiness-root",
          kind: "layout" as const,
          name: "Readiness Root",
          sourceType: "FRAME",
          tokens: [{ property: "itemSpacing", name: "space.readiness.300" }],
          get children() {
            childAccesses += 1;
            return childNodes;
          },
          layout: {
            direction: "row" as const,
            gap: 8,
            padding: { top: 0, right: 0, bottom: 0, left: 0 }
          }
        }
      ]
    },
    childAccessCount: () => childAccesses,
    nodeCount: componentCount + 1
  };
};
