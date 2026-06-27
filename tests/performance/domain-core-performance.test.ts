import { afterAll, describe, expect, it } from "vitest";
import type { ComponentMap } from "@core/codegen/ComponentMap";
import type { DesignAst, DesignAstNode } from "@core/design/DesignAst";
import {
  flattenDesignAstNodes,
  flattenDesignAstNodesWithDepth
} from "@core/design/DesignAstTraversal";
import { visitDesignAst } from "@core/design/DesignAstVisitor";
import { redactSensitiveText } from "@core/errors/AppError";
import type { ImplementationAst } from "@core/implementation/ImplementationAst";
import { visitImplementationAst } from "@core/implementation/ImplementationAstVisitor";
import { trustExternalUrl, trustedRedirectTarget } from "@core/security/TrustedContent";
import {
  buildArtifactBundle,
  buildThemeModeCoverage,
  buildTokenSetSummary,
  inspectDesignTokens,
  scoreDesignReadiness,
  type GeneratedSnippet
} from "@modules/code-generation";
import {
  attachStorybookVariantLinks,
  buildComponentMapWorkbench,
  buildComponentPlayground
} from "@modules/implementation-intake/Domain/ComponentMapWorkbench";
import { createDefaultSettings } from "@modules/settings-management/Domain/Settings";
import { buildConnectionDiagnostics } from "@modules/settings-management/Domain/ConnectionDiagnostics";
import { buildProviderHealthSnapshot } from "@modules/settings-management/Domain/ProviderHealth";
import {
  appendHandoffHistoryEntry,
  coerceHandoffHistoryDocument,
  listHandoffHistoryEntries,
  type HandoffHistoryDocument
} from "@modules/task-management/Domain/HandoffHistory";
import {
  buildHandoffBaseline,
  compareDesignToHandoffBaseline
} from "@modules/task-management/Domain/HandoffLifecycle";
import {
  suggestNativeFieldMappings,
  suggestNativeFieldMappingsWithFallbacks,
  type NativeFieldDescriptor
} from "@modules/task-management/Domain/NativeFieldDiscovery";
import {
  createVisualBaselineApprovalRecord,
  summarizeVisualBaselineApprovals
} from "@modules/visual-qa/Domain/VisualBaselineApproval";
import {
  expectTailLatencyWithinBudget,
  measureTailLatency
} from "./latencyBudget";
import {
  formatPerformanceReport,
  recordPerformanceEntry,
  writePerformanceReport
} from "./performanceReport";

describe("Domain/Core performance diagnostics", () => {
  afterAll(() => {
    writePerformanceReport(recordedDomainCoreEntries, {
      directory: "reports/performance",
      basename: "domain-core-latest"
    });
  });

  it("keeps Core redaction and trusted URL validation bounded for large diagnostic batches", async () => {
    const diagnostics = diagnosticMessages(700);
    const urls = trustedUrlCandidates(700);
    let redactedCount = 0;
    let rejectedCount = 0;

    const metrics = await measureTailLatency(
      () => {
        redactedCount = diagnostics.filter((message) =>
          redactSensitiveText(message).includes("[redacted]")
        ).length;
        rejectedCount = urls.filter((url) => !trustExternalUrl(url).ok).length;

        expect(
          trustedRedirectTarget(
            "https://api.github.com/repos/figops/app",
            "/repos/figops/app/issues"
          )
        ).toMatchObject({ ok: true });
      },
      { samples: 25, warmup: 5 }
    );

    expect(redactedCount).toBe(700);
    expect(rejectedCount).toBeGreaterThan(250);
    record("Core redaction and trusted URL sweep", "Core", metrics, { p50Ms: 23, p95Ms: 30, p99Ms: 60 }, "Covers large copied diagnostics, credentialed URLs, query secrets, and private-host rejection.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 23, p95Ms: 30, p99Ms: 60 });
  });

  it("keeps shared DesignAstTraversal flattening bounded for large component grids", async () => {
    const designAst = designAstWithComponentGrid(800);
    let flatCount = 0;
    let deepestNodeDepth = 0;

    const metrics = await measureTailLatency(
      () => {
        flatCount = flattenDesignAstNodes(designAst.roots).length;
        deepestNodeDepth = Math.max(
          ...flattenDesignAstNodesWithDepth(designAst.roots).map((entry) => entry.depth)
        );
      },
      { samples: 20, warmup: 4 }
    );

    expect(flatCount).toBe(801);
    expect(deepestNodeDepth).toBe(1);
    record("Core shared DesignAstTraversal flattening", "Core", metrics, { p50Ms: 12, p95Ms: 20, p99Ms: 40 }, "Covers shared pre-order Design AST traversal helpers used by codegen and implementation intake.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 12, p95Ms: 20, p99Ms: 40 });
  });

  it("keeps component-map workbench suggestions and playground rows bounded for large local maps", async () => {
    const designAst = designAstWithComponentGrid(260);
    const implementationAst = implementationAstForComponents(260);
    const componentMap = componentMapForComponents(260);
    const linkedMap = attachStorybookVariantLinks(
      componentMap,
      Array.from({ length: 80 }, (_, index) => ({
        figmaComponentName: `Mapped Component ${index}`,
        storyId: `checkout-component-${index}--primary`,
        storyUrl: `https://storybook.example.test/?path=/story/checkout-component-${index}--primary`,
        variant: { name: "Variant", value: "Primary" },
        args: { disabled: false, label: `Label ${index}` }
      }))
    );
    const examples = Object.fromEntries(
      Array.from({ length: 260 }, (_, index) => [
        `MappedComponent${index}`,
        `<MappedComponent${index} label="Label ${index}" />`
      ])
    );
    let suggestionCount = 0;
    let playgroundCount = 0;

    const metrics = await measureTailLatency(
      () => {
        const workbench = buildComponentMapWorkbench(designAst, implementationAst, linkedMap);
        const playground = buildComponentPlayground({
          componentMap: linkedMap,
          designAst,
          generatedExamples: examples,
          implementationAst
        });

        suggestionCount = workbench.suggestions.length;
        playgroundCount = playground.length;
        expect(workbench.diagnostics[0]).toMatchObject({ kind: "mapped" });
      },
      { samples: 20, warmup: 4 }
    );

    expect(suggestionCount).toBe(260);
    expect(playgroundCount).toBe(260);
    record("Domain component-map workbench sweep", "Domain", metrics, { p50Ms: 90, p95Ms: 120, p99Ms: 240 }, "Exercises component suggestion, Storybook link attachment, and playground row projection.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 90, p95Ms: 120, p99Ms: 240 });
  });

  it("keeps token inspection and readiness scoring bounded for deep design trees", async () => {
    const designAst = designAstWithTokenTree(18, 18);
    const implementationAst = implementationAstForDesignTokens(designAst);
    const interactionTags = Object.fromEntries(
      designAst.sourceNodeIds.slice(0, 80).map((nodeId, index) => [
        nodeId,
        { role: index % 2 === 0 ? "button" : "link", actions: ["open"], states: ["enabled"] }
      ])
    );
    let totalReferences = 0;
    let gapCount = 0;

    const metrics = await measureTailLatency(
      () => {
        const inspection = inspectDesignTokens(designAst, { implementationAst });
        const readiness = scoreDesignReadiness(designAst, {
          breakpointFrames: [
            { breakpoint: "mobile", frameName: "Checkout Mobile", nodeId: "root-0" },
            { breakpoint: "tablet", frameName: "Checkout Tablet", nodeId: "root-1" },
            { breakpoint: "desktop", frameName: "Checkout Desktop", nodeId: "root-2" }
          ],
          interactionTags
        });

        totalReferences = inspection.summary.totalReferences;
        gapCount = readiness.gaps.length;
      },
      { samples: 22, warmup: 5 }
    );

    expect(totalReferences).toBeGreaterThan(900);
    expect(gapCount).toBeGreaterThan(100);
    record("Domain token inspection and readiness scoring", "Domain", metrics, { p50Ms: 68, p95Ms: 90, p99Ms: 180 }, "Covers deep token traversal, implementation token lookup, gap grouping, and readiness scoring.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 68, p95Ms: 90, p99Ms: 180 });
  });

  it("keeps DesignAstVisitor and ImplementationAstVisitor traversal bounded for large ASTs", async () => {
    const designAst = designAstWithTokenTree(20, 20);
    const implementationAst = implementationAstForDesignTokens(designAst);
    let designNodeCount = 0;
    let implementationComponentCount = 0;
    let tokenCount = 0;

    const metrics = await measureTailLatency(
      () => {
        const stats = {
          designNodes: 0,
          implementationComponents: 0,
          tokens: 0
        };

        visitDesignAst(
          designAst,
          {
            visitNode: (_node, context) => {
              context.state.designNodes += 1;
            },
            visitToken: (_token, context) => {
              context.state.tokens += 1;
            }
          },
          stats
        );
        visitImplementationAst(
          implementationAst,
          {
            visitComponent: (_component, context) => {
              context.state.implementationComponents += 1;
            },
            visitToken: (_token, context) => {
              context.state.tokens += 1;
            }
          },
          stats
        );

        designNodeCount = stats.designNodes;
        implementationComponentCount = stats.implementationComponents;
        tokenCount = stats.tokens;
      },
      { samples: 25, warmup: 5 }
    );

    expect(designNodeCount).toBe(420);
    expect(implementationComponentCount).toBe(420);
    expect(tokenCount).toBe(2_520);
    record("Core AST visitor traversal sweep", "Core", metrics, { p50Ms: 34, p95Ms: 45, p99Ms: 90 }, "Covers reusable Visitor traversal for large design and implementation ASTs.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 34, p95Ms: 45, p99Ms: 90 });
  });

  it("keeps token package, theme coverage, and artifact bundle derivation bounded", async () => {
    const designAst = designAstWithTokenTree(14, 18);
    const componentMap = componentMapForComponents(252);
    const snippets = generatedSnippets(12, designAst.sourceNodeIds);
    const beforeTokens = tokenDictionary("before", 500);
    const afterTokens = {
      ...tokenDictionary("before", 500),
      ...tokenDictionary("after", 120)
    };
    let tokenSetCount = 0;
    let missingModeCount = 0;
    let fileCount = 0;

    const metrics = await measureTailLatency(
      () => {
        const tokenSets = buildTokenSetSummary(designAst, { handoffScope: "Checkout" });
        const themeCoverage = buildThemeModeCoverage({
          requiredModes: ["light", "dark", "brand"],
          tokenModes: themeModesForTokens(500)
        });
        const bundle = buildArtifactBundle({
          id: "checkout-handoff",
          componentMap,
          designAst,
          handoff: { itemId: "UX-42", status: "ready" },
          snippets
        });
        const diffSize = Object.keys(afterTokens).filter(
          (token) => beforeTokens[token] !== afterTokens[token]
        ).length;

        tokenSetCount = tokenSets.sets.length;
        missingModeCount = themeCoverage.missing.length;
        fileCount = bundle.files.length + diffSize;
      },
      { samples: 20, warmup: 4 }
    );

    expect(tokenSetCount).toBeGreaterThan(10);
    expect(missingModeCount).toBeGreaterThan(150);
    expect(fileCount).toBeGreaterThan(120);
    record("Domain token package and artifact derivation", "Domain", metrics, { p50Ms: 60, p95Ms: 80, p99Ms: 160 }, "Covers token set grouping, theme-mode coverage, bundle JSON generation, and token diff sizing.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 60, p95Ms: 80, p99Ms: 160 });
  });

  it("keeps native-field suggestion scans bounded for wide provider schemas", async () => {
    const fields = nativeFields(1_200);
    const fallbacks = {
      acceptanceCriteria: ["Acceptance Criteria", "Custom Acceptance"],
      designSpec: ["Design Spec URL", "FigOps Design Spec"],
      handoffStatus: ["FigOps Status"],
      sprint: ["Iteration Path", "Sprint Name"],
      stagingUrl: ["Preview URL", "Staging URL"]
    } as const;
    let suggestedKeys = 0;

    const metrics = await measureTailLatency(
      () => {
        const direct = suggestNativeFieldMappings(fields);
        const withFallbacks = suggestNativeFieldMappingsWithFallbacks(fields, fallbacks);
        suggestedKeys = new Set([...Object.keys(direct), ...Object.keys(withFallbacks)]).size;
      },
      { samples: 30, warmup: 6 }
    );

    expect(suggestedKeys).toBe(5);
    record("Domain native-field suggestion sweep", "Domain", metrics, { p50Ms: 19, p95Ms: 25, p99Ms: 50 }, "Covers candidate matching across large custom-field lists without adapter calls.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 19, p95Ms: 25, p99Ms: 50 });
  });

  it("keeps handoff baseline comparison and document history coercion bounded", async () => {
    const baselineAst = designAstWithTokenTree(12, 18);
    const currentAst = mutateDesignAstForBaseline(baselineAst);
    const componentMap = componentMapForComponents(216);
    const storedHistory = storedHandoffHistoryDocument(40, 18);
    let changeCount = 0;
    let historyCount = 0;

    const metrics = await measureTailLatency(
      () => {
        const baseline = buildHandoffBaseline({
          componentMap,
          createdAt: "2026-06-04T15:00:00.000Z",
          designAst: baselineAst,
          handoffId: "handoff-1"
        });
        const comparison = compareDesignToHandoffBaseline(currentAst, baseline);
        const document = coerceHandoffHistoryDocument(storedHistory, {
          maxEntriesPerNode: 12,
          maxMetadataKeys: 8,
          maxStringLength: 180
        });

        changeCount = comparison.groups.reduce((total, group) => total + group.changes.length, 0);
        historyCount = listHandoffHistoryEntries(document).length;
      },
      { samples: 20, warmup: 4 }
    );

    expect(changeCount).toBeGreaterThan(150);
    expect(historyCount).toBe(40 * 12);
    record("Domain handoff baseline and history coercion", "Domain", metrics, { p50Ms: 90, p95Ms: 120, p99Ms: 240 }, "Covers baseline signatures, sorted diffs, audit redaction, per-node trimming, and history flattening.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 90, p95Ms: 120, p99Ms: 240 });
  });

  it("keeps settings diagnostics and provider health aggregation bounded across catalog-like sweeps", async () => {
    const settings = {
      ...createDefaultSettings(),
      activeIssueTracker: "github-enterprise-server" as const,
      activeSourceControl: "github" as const,
      activeDocumentationProvider: "confluence" as const,
      credentials: {
        platformProfiles: {
          confluence: {
            baseUrl: "https://docs.atlassian.net/wiki",
            repository: "space/page",
            token: "confluence-token"
          },
          github: {
            repository: "figops/app",
            token: "github-token"
          },
          "github-enterprise-server": {
            baseUrl: "https://github.company.test/api/v3",
            repository: "figops/app",
            token: "github-enterprise-token"
          }
        }
      }
    };
    let diagnosticChecks = 0;
    let degradedCapabilities = 0;

    const metrics = await measureTailLatency(
      () => {
        const issueDiagnostics = buildConnectionDiagnostics({
          manifest: { allowedDomains: ["https://api.github.com", "https://docs.atlassian.net"] },
          permissionProbe: {
            canReadItems: true,
            canWriteComments: false,
            canReadPullRequests: true
          },
          settings,
          target: "issueTracker"
        });
        const sourceDiagnostics = buildConnectionDiagnostics({
          manifest: { allowedDomains: ["https://api.github.com"] },
          permissionProbe: { canReadPullRequests: true, canReadCommits: true },
          settings,
          target: "sourceControl"
        });
        const health = buildProviderHealthSnapshot({
          capabilities: [
            "canWriteComments",
            "canPushDesignSpec",
            "canReadCommits",
            "canReadBranches"
          ],
          checkedAt: "2026-06-04T15:00:00.000Z",
          failures: [
            {
              affectedCapabilities: ["canWriteComments", "canPushDesignSpec"],
              kind: "auth-scope",
              message: "Token lacks write scopes."
            },
            {
              affectedCapabilities: ["canReadCommits", "canReadBranches"],
              kind: "rate-limit",
              retryAfterSeconds: 90
            }
          ],
          provider: "github"
        });

        diagnosticChecks = issueDiagnostics.checks.length + sourceDiagnostics.checks.length;
        degradedCapabilities = health.degradedCapabilities.length;
      },
      { samples: 30, warmup: 6 }
    );

    expect(diagnosticChecks).toBeGreaterThan(0);
    expect(degradedCapabilities).toBe(4);
    record("Domain settings diagnostics and provider health sweep", "Domain", metrics, { p50Ms: 27, p95Ms: 35, p99Ms: 70 }, "Covers manifest checks, capability permissions, provider profiles, and health degradation grouping.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 27, p95Ms: 35, p99Ms: 70 });
  });

  it("keeps visual baseline approval normalization and summary bounded for large local records", async () => {
    const requests = visualApprovalRequests(900);
    let accepted = 0;
    let rejected = 0;
    let viewportLabels = 0;

    const metrics = await measureTailLatency(
      () => {
        const records = requests.map(createVisualBaselineApprovalRecord);
        const summary = summarizeVisualBaselineApprovals(records);
        accepted = summary.accepted;
        rejected = summary.rejected;
        viewportLabels = summary.viewportLabels.length;
      },
      { samples: 25, warmup: 5 }
    );

    expect(accepted).toBe(450);
    expect(rejected).toBe(450);
    expect(viewportLabels).toBe(900);
    record("Domain visual baseline approval summary", "Domain", metrics, { p50Ms: 27, p95Ms: 35, p99Ms: 70 }, "Covers approval value-object normalization, ignored regions, latest status, and viewport labels.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 27, p95Ms: 35, p99Ms: 70 });
  });

  it("produces a ranked Domain/Core performance report", () => {
    const report = formatPerformanceReport(recordedDomainCoreEntries);

    expect(recordedDomainCoreEntries).toHaveLength(10);
    expect(report).toContain("Core redaction and trusted URL sweep");
    expect(report).toContain("Core shared DesignAstTraversal flattening");
    expect(report).toContain("Core AST visitor traversal sweep");
    expect(report).toContain("Domain token inspection and readiness scoring");
    expect(report).toContain("Domain handoff baseline and history coercion");
  });
});

const recordedDomainCoreEntries: ReturnType<typeof recordPerformanceEntry>[] = [];

const record = (
  name: string,
  layer: string,
  metrics: Parameters<typeof recordPerformanceEntry>[0]["metrics"],
  budget: Parameters<typeof recordPerformanceEntry>[0]["budget"],
  notes?: string
) => {
  recordedDomainCoreEntries.push(
    recordPerformanceEntry({
      name,
      layer,
      kind: "diagnostic",
      metrics,
      budget,
      notes
    })
  );
};

const diagnosticMessages = (count: number): readonly string[] =>
  Array.from({ length: count }, (_, index) =>
    [
      `Authorization: Bearer secret-token-${index}`,
      `https://user:password-${index}@api.example.test/work?apiToken=query-secret-${index}`,
      `{"client_secret":"json-secret-${index}","refresh_token":"refresh-secret-${index}"}`,
      `github_pat_${"A".repeat(24)}${index}`
    ].join(" ")
  );

const trustedUrlCandidates = (count: number): readonly string[] =>
  Array.from({ length: count }, (_, index) => {
    if (index % 5 === 0) return `https://api.github.com/repos/figops/app/issues/${index}`;
    if (index % 5 === 1) return `http://api.example.test/issues/${index}`;
    if (index % 5 === 2) return `https://user:pass@example.test/${index}`;
    if (index % 5 === 3) return `https://192.168.1.${index % 255}/internal`;
    return `javascript:alert(${index})`;
  });

const designAstWithComponentGrid = (count: number): DesignAst => ({
  sourceNodeIds: ["grid-root"],
  warnings: [],
  roots: [
    {
      id: "grid-root",
      kind: "layout",
      name: "Checkout Component Grid",
      sourceType: "FRAME",
      tokens: [],
      children: Array.from({ length: count }, (_, index): DesignAstNode => ({
        id: `component-${index}`,
        kind: "component",
        name: `Mapped Component ${index}`,
        sourceType: "INSTANCE",
        tokens: tokenReferences(index),
        children: [],
        component: {
          figmaComponentName: `Mapped Component ${index}`,
          targetComponentName: index % 3 === 0 ? `MappedComponent${index}` : undefined,
          variants: [{ name: "Variant", value: index % 2 === 0 ? "Primary" : "Secondary" }],
          states: [{ name: "Disabled", value: index % 5 === 0 }],
          props: { label: `Label ${index}`, index }
        }
      })),
      layout: {
        direction: "grid",
        gap: 12,
        padding: { top: 16, right: 16, bottom: 16, left: 16 }
      }
    }
  ]
});

const designAstWithTokenTree = (rootCount: number, childrenPerRoot: number): DesignAst => {
  const roots = Array.from({ length: rootCount }, (_, rootIndex): DesignAstNode => ({
    id: `root-${rootIndex}`,
    kind: "layout",
    name: `Checkout ${rootIndex % 4 === 0 ? "Mobile" : "Section"} ${rootIndex}`,
    sourceType: "FRAME",
    tokens: tokenReferences(rootIndex),
    children: Array.from({ length: childrenPerRoot }, (_, childIndex): DesignAstNode => {
      const index = rootIndex * childrenPerRoot + childIndex;
      return {
        id: `node-${index}`,
        kind: childIndex % 3 === 0 ? "component" : "element",
        name: childIndex % 3 === 0 ? `Mapped Component ${index}` : `Surface ${index}`,
        sourceType: childIndex % 3 === 0 ? "INSTANCE" : "RECTANGLE",
        resizing: {
          horizontal: childIndex % 2 === 0 ? "fill" : "hug",
          vertical: "hug",
          grow: childIndex % 2
        },
        tokens: tokenReferences(index),
        children: [],
        ...(childIndex % 3 === 0
          ? {
              component: {
                figmaComponentName: `Mapped Component ${index}`,
                targetComponentName: index % 4 === 0 ? `MappedComponent${index}` : undefined,
                variants: [{ name: "Variant", value: "Primary" }],
                states: [{ name: "Disabled", value: false }],
                props: { label: `Label ${index}` }
              }
            }
          : {})
      } as DesignAstNode;
    }),
    layout: {
      direction: rootIndex % 2 === 0 ? "column" : "row",
      gap: 8 + (rootIndex % 5),
      padding: { top: 16, right: 20, bottom: 16, left: 20 }
    }
  }));

  return {
    sourceNodeIds: roots.flatMap((root) => [root.id, ...root.children.map((child) => child.id)]),
    roots,
    warnings: roots.flatMap((root) =>
      root.children.flatMap((child, index) =>
        index % 4 === 0
          ? [
              {
                kind: "missing-token" as const,
                message: `${child.name} has visible styling without a bound design token.`,
                nodeId: child.id
              }
            ]
          : []
      )
    )
  };
};

const mutateDesignAstForBaseline = (designAst: DesignAst): DesignAst => ({
  ...designAst,
  roots: designAst.roots.map((root, rootIndex) => ({
    ...root,
    tokens: root.tokens.map((token, tokenIndex) =>
      tokenIndex === 0 ? { ...token, name: `${token.name}.changed` } : token
    ),
    ...(root.kind === "layout"
      ? {
          layout: {
            ...root.layout,
            gap: (root.layout.gap ?? 0) + rootIndex + 1
          }
        }
      : {}),
    children: root.children.map((child, childIndex) => ({
      ...child,
      tokens: child.tokens.map((token, tokenIndex) =>
        tokenIndex === 0 || childIndex % 2 === 0
          ? { ...token, name: `${token.name}.changed` }
          : token
      )
    }))
  }))
});

const tokenReferences = (index: number) => [
  {
    property: "fills",
    name: `Color${index % 24}/Primary`,
    fallbackValue: `#${(index % 255).toString(16).padStart(2, "0")}3366`
  },
  {
    property: "itemSpacing",
    name: `Space${index % 16}/Gap`,
    fallbackValue: String(4 + (index % 12))
  },
  {
    property: "cornerRadius",
    name: `Radius${index % 8}/Default`,
    fallbackValue: String(index % 10)
  }
];

const componentMapForComponents = (count: number): ComponentMap => ({
  entries: Array.from({ length: count }, (_, index) => ({
    figmaComponentName: `Mapped Component ${index}`,
    targetComponentName: `MappedComponent${index}`,
    framework: "reactJsx" as const,
    defaultProps: { variant: "Primary", index },
    imports: [`import { MappedComponent${index} } from "./components";`]
  }))
});

const implementationAstForComponents = (count: number): ImplementationAst => ({
  sourceId: "storybook-large",
  components: Array.from({ length: count }, (_, index) => ({
    id: `implementation-${index}`,
    name: `MappedComponent${index}`,
    props: {
      disabled: index % 5 === 0,
      index,
      label: `Label ${index}`,
      variant: index % 2 === 0 ? "Primary" : "Secondary"
    },
    states: [{ name: "Disabled", value: index % 5 === 0 }],
    tokens: tokenReferences(index).map((token) => ({
      property: token.property,
      name: index % 7 === 0 ? `${token.name}.implementation` : token.name,
      value: token.fallbackValue
    }))
  }))
});

const implementationAstForDesignTokens = (designAst: DesignAst): ImplementationAst => ({
  sourceId: "implementation-token-fixture",
  components: flattenDesignNodes(designAst.roots).map((node, index) => ({
    id: `implementation-${node.id}`,
    name: node.kind === "component" ? node.component.targetComponentName ?? node.name : node.name,
    tokens: node.tokens.map((token) => ({
      property: token.property,
      name: index % 5 === 0 ? `${token.name}.mismatch` : token.name,
      value: token.fallbackValue
    }))
  }))
});

const generatedSnippets = (
  count: number,
  sourceNodeIds: readonly string[]
): readonly GeneratedSnippet[] =>
  Array.from({ length: count }, (_, index) => ({
    title: `Generated Snippet ${index}`,
    language: "TYPESCRIPT" as const,
    code: `export const Snippet${index} = () => <section data-index="${index}" />;`,
    framework: "reactJsx" as const,
    fileExtension: ".tsx" as const,
    imports: [`import { Component${index} } from "./components";`],
    sourceNodeIds
  }));

const tokenDictionary = (prefix: string, count: number): Record<string, string> =>
  Object.fromEntries(
    Array.from({ length: count }, (_, index) => [
      `Color/${index}/Primary`,
      `${prefix}-${index}`
    ])
  );

const themeModesForTokens = (count: number): Record<string, readonly string[]> =>
  Object.fromEntries(
    Array.from({ length: count }, (_, index) => [
      `Color/${index}/Primary`,
      index % 3 === 0 ? ["light", "dark", "brand"] : index % 3 === 1 ? ["light"] : ["dark"]
    ])
  );

const nativeFields = (count: number): readonly NativeFieldDescriptor[] => [
  ...Array.from({ length: count }, (_, index) => ({
    custom: index % 2 === 0,
    id: `customfield_${index}`,
    name: `Business Field ${index}`,
    type: index % 3 === 0 ? "string" : "option"
  })),
  {
    custom: true,
    id: "customfield_acceptance",
    name: "Acceptance Criteria",
    type: "text"
  },
  {
    custom: true,
    id: "customfield_design_spec",
    name: "FigOps Design Spec",
    type: "url"
  },
  {
    custom: true,
    id: "customfield_handoff",
    name: "FigOps Status",
    type: "option"
  },
  {
    custom: false,
    id: "System.IterationPath",
    name: "Iteration Path",
    type: "treePath"
  },
  {
    custom: true,
    id: "customfield_preview",
    name: "Preview URL",
    type: "url"
  }
];

const storedHandoffHistoryDocument = (
  nodeCount: number,
  entriesPerNode: number
): HandoffHistoryDocument => {
  let document = { version: 1, nodes: {} } as HandoffHistoryDocument;
  for (let nodeIndex = 0; nodeIndex < nodeCount; nodeIndex += 1) {
    for (let entryIndex = 0; entryIndex < entriesPerNode; entryIndex += 1) {
      document = appendHandoffHistoryEntry(
        document,
        {
          kind: entryIndex % 3 === 0 ? "spec" : entryIndex % 3 === 1 ? "comment" : "qa",
          nodeId: `node-${nodeIndex}`,
          itemId: `UX-${nodeIndex}`,
          provider: "jira-cloud",
          correlationId: `corr-${nodeIndex}-${entryIndex}`,
          occurredAt: `2026-06-04T15:${String(entryIndex % 60).padStart(2, "0")}:00.000Z`,
          summary: `Published handoff with token=inline-secret-${entryIndex}`,
          metadata: {
            apiToken: `metadata-secret-${entryIndex}`,
            callbackUrl: `https://example.test/callback?sig=signature-secret-${entryIndex}`,
            nested: {
              password: `nested-secret-${entryIndex}`,
              notes: "x".repeat(400)
            }
          }
        },
        { maxEntriesPerNode: entriesPerNode }
      );
    }
  }

  return document;
};

const visualApprovalRequests = (
  count: number
): Parameters<typeof createVisualBaselineApprovalRecord>[0][] =>
  Array.from({ length: count }, (_, index) => ({
    id: `approval-${index}`,
    nodeId: `node-${index % 40}`,
    targetUrl: `https://preview.example.test/checkout/${index}`,
    status: index % 2 === 0 ? "accepted" : "rejected",
    viewport: {
      width: index % 3 === 0 ? 1440 : 390,
      height: index % 3 === 0 ? 900 : 844,
      name: index % 3 === 0 ? "Desktop" : "Mobile"
    },
    theme: index % 2 === 0 ? "light" : "dark",
    ignoredRegions: [
      { x: 0, y: 0, width: 120, height: 40, reason: `Clock ${index}` },
      { x: 20, y: 80, width: 160, height: 90, reason: `Avatar ${index}` }
    ],
    handoffHistoryCorrelationId: `corr-${index}`,
    diff: {
      width: 96,
      height: 96,
      totalPixels: 96 * 96,
      differentPixels: index,
      differencePercent: index / 100,
      averageDelta: index / 10_000,
      maxDelta: index / 1_000,
      passes: index % 2 === 0
    },
    comment: index % 2 === 0 ? undefined : `Reject baseline ${index}`,
    approvedAt: `2026-06-04T16:${String(index % 60).padStart(2, "0")}:00.000Z`
  }));

const flattenDesignNodes = (nodes: readonly DesignAstNode[]): readonly DesignAstNode[] =>
  nodes.flatMap((node) => [node, ...flattenDesignNodes(node.children)]);
