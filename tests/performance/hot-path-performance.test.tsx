import { render, screen } from "@testing-library/react";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentMap } from "@core/codegen/ComponentMap";
import type { FetchLike } from "@core/http/FetchLike";
import type { SelectionNodeSnapshot, SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import type { DesignAst, DesignAstNode } from "@modules/code-generation";
import {
  DefaultCompilerFactory,
  buildDesignAst
} from "@modules/code-generation";
import {
  compareImplementationToDesign,
  DomSnapshotImplementationParser,
  ReactFrameworkImplementationParser,
  VueFrameworkImplementationParser,
  SvelteFrameworkImplementationParser,
  AngularFrameworkImplementationParser,
  RazorImplementationParser,
  StorybookCsfImplementationParser,
  ImplementationParserRegistry
} from "@modules/implementation-intake";
import {
  AsanaTrackerAdapter,
  ClickUpTrackerAdapter,
  FigmaCanvasLinkRepository,
  LinearTrackerAdapter,
  MondayTrackerAdapter,
  buildTaskPanelReadModel,
  createDefaultCapabilities,
  sanitizeRichText
} from "@modules/task-management";
import { buildSettingsPanelReadModel, createDefaultSettings } from "@modules/settings-management";
import { FigmaVisualQaRepository } from "@modules/visual-qa";
import { RichTextContent } from "@modules/task-management/UI/RichTextContent";
import {
  expectTailLatencyWithinBudget,
  measureTailLatency
} from "./latencyBudget";
import {
  recordPerformanceEntry,
  writePerformanceReport
} from "./performanceReport";

describe("hot-path performance diagnostics", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  afterAll(() => {
    writePerformanceReport(recordedHotPathEntries, {
      directory: "reports/performance",
      basename: "hot-path-latest"
    });
  });

  it("measures worst-case implementation component matching separately from parsing", async () => {
    const componentCount = 1_200;
    const designAst = designAstWithComponents(componentCount);
    const implementationAst = {
      sourceId: "large-implementation",
      components: [
        {
          id: "implementation-root",
          name: "Root",
          layout: { direction: "column" }
        },
        ...Array.from({ length: componentCount }, (_, index) => {
          const reversed = componentCount - 1 - index;
          return {
            id: `implementation-${reversed}`,
            name: `MappedComponent${reversed}`,
            props: { label: `Button ${reversed}`, variant: "Primary" }
          };
        })
      ]
    };

    const metrics = await measureTailLatency(
      () => {
        const result = compareImplementationToDesign(designAst, implementationAst);
        expect(result.differences).toHaveLength(0);
      },
      { samples: 25, warmup: 5 }
    );

    record("Implementation matching with reversed large inputs", "Domain", metrics, { p50Ms: 27, p95Ms: 35, p99Ms: 70 }, "Finds possible quadratic behavior in code-back-in comparison.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 27, p95Ms: 35, p99Ms: 70 });
  });

  it("measures DOM snapshot parsing and implementation comparison as separate parts", async () => {
    const source = domSnapshotSource(260);
    const parser = new DomSnapshotImplementationParser();
    const designAst = designAstWithComponents(260);

    const parseMetrics = await measureTailLatency(
      () => {
        const ast = parser.parse({ sourceId: "dom-large", sourceKind: "dom", source });
        expect(ast.components).toHaveLength(260);
      },
      { samples: 25, warmup: 5 }
    );

    record("DOM implementation snapshot parsing", "Infrastructure", parseMetrics, { p50Ms: 53, p95Ms: 70, p99Ms: 140 }, "Regex + attribute parsing for large DOM snapshots.");
    expectTailLatencyWithinBudget(parseMetrics, { p50Ms: 53, p95Ms: 70, p99Ms: 140 });

    const workflowMetrics = await measureTailLatency(
      () => {
        const ast = parser.parse({ sourceId: "dom-large", sourceKind: "dom", source });
        const result = compareImplementationToDesign(designAst, ast);
        expect(result.differences.length).toBeGreaterThan(0);
      },
      { samples: 20, warmup: 4 }
    );

    record("DOM parse plus design comparison", "Workflow", workflowMetrics, { p50Ms: 90, p95Ms: 120, p99Ms: 240 }, "Decomposes the full code-back-in path after parser-only timing.");
    expectTailLatencyWithinBudget(workflowMetrics, { p50Ms: 90, p95Ms: 120, p99Ms: 240 });
  });

  it("measures framework source parser registry fan-out", async () => {
    const registry = new ImplementationParserRegistry({
      react: new ReactFrameworkImplementationParser(),
      vue: new VueFrameworkImplementationParser(),
      svelte: new SvelteFrameworkImplementationParser(),
      angular: new AngularFrameworkImplementationParser(),
      razor: new RazorImplementationParser(),
      storybook: new StorybookCsfImplementationParser()
    });
    const sources = frameworkSources(180);

    const metrics = await measureTailLatency(
      () => {
        const total = sources.reduce((count, request) => count + registry.parse(request).components.length, 0);
        expect(total).toBeGreaterThan(800);
      },
      { samples: 25, warmup: 5 }
    );

    record("Framework implementation parser registry sweep", "Infrastructure", metrics, { p50Ms: 57, p95Ms: 75, p99Ms: 150 }, "Covers React, Vue, Svelte, Angular, Razor, and Storybook parser routing.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 57, p95Ms: 75, p99Ms: 150 });
  });

  it("measures large component-map codegen across representative targets", async () => {
    const snapshot = largeMappedSnapshot(360);
    const componentMap = largeComponentMap(360);
    const designAst = buildDesignAst(snapshot, componentMap);
    const compilerFactory = new DefaultCompilerFactory();
    const frameworks = ["reactJsx", "tailwindHtml", "flutter", "plainRazor", "styleDictionary"] as const;

    const metrics = await measureTailLatency(
      () => {
        const outputs = frameworks.map((framework) =>
          compilerFactory.getCompiler(framework).compile({
            framework,
            snapshot,
            componentMap,
            designAst
          })
        );
        expect(outputs).toHaveLength(frameworks.length);
        expect(outputs.some((output) => output.code.length > 1_000)).toBe(true);
      },
      { samples: 20, warmup: 4 }
    );

    record("Large component-map codegen target sweep", "Infrastructure", metrics, { p50Ms: 68, p95Ms: 90, p99Ms: 180 }, "Exercises repeated map lookup, AST lookup, and nested code string generation.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 68, p95Ms: 90, p99Ms: 180 });
  });

  it("decomposes large codegen cost by target compiler", async () => {
    const snapshot = largeMappedSnapshot(360);
    const componentMap = largeComponentMap(360);
    const designAst = buildDesignAst(snapshot, componentMap);
    const compilerFactory = new DefaultCompilerFactory();
    const frameworks = ["reactJsx", "tailwindHtml", "flutter", "plainRazor", "styleDictionary"] as const;

    for (const framework of frameworks) {
      const metrics = await measureTailLatency(
        () => {
          const output = compilerFactory.getCompiler(framework).compile({
            framework,
            snapshot,
            componentMap,
            designAst
          });
          expect(output.code.length).toBeGreaterThan(100);
        },
        { samples: 20, warmup: 3 }
      );

      record(`Large codegen target: ${framework}`, "Infrastructure", metrics, { p50Ms: 53, p95Ms: 70, p99Ms: 140 }, "Decomposes the target sweep to identify compiler-specific bottlenecks.");
      expectTailLatencyWithinBudget(metrics, { p50Ms: 53, p95Ms: 70, p99Ms: 140 });
    }
  });

  it("measures Figma canvas link and dev-resource fan-out", async () => {
    const nodes = fakeFigmaNodes(60);
    vi.stubGlobal("figma", {
      currentPage: {
        selection: nodes
      },
      getNodeById: vi.fn((nodeId: string) => nodes.find((node) => node.id === nodeId) ?? null)
    });
    const repository = new FigmaCanvasLinkRepository();
    const item = trackedItemWithDevelopmentLinks(80);
    const sampling = { samples: 20, warmup: 4 };

    const metrics = await measureTailLatency(
      async () => {
        await repository.linkSelection({
          item,
          snapshot: { selectedNodeIds: nodes.map((node) => node.id), nodes: [] }
        });
      },
      sampling
    );

    const totalOperations = sampling.samples + sampling.warmup;
    expect(nodes[0].setPluginData).toHaveBeenCalledTimes(totalOperations);
    expect(nodes[0].addDevResourceAsync).toHaveBeenCalled();
    record("Figma canvas link and dev-resource fan-out", "Infrastructure", metrics, { p50Ms: 68, p95Ms: 90, p99Ms: 180 }, "Covers selected-node fan-out, task serialization, relaunch data, and dev-resource dedupe.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 68, p95Ms: 90, p99Ms: 180 });
  });

  it("measures Visual QA overlay PNG byte encoding separately from diffing", async () => {
    const bytes = new Uint8Array(96_000);
    bytes.forEach((_value, index) => {
      bytes[index] = index % 255;
    });
    const selection = {
      exportAsync: vi.fn(async () => bytes)
    };
    vi.stubGlobal("figma", {
      currentPage: {
        selection: [selection]
      }
    });
    const repository = new FigmaVisualQaRepository();

    const metrics = await measureTailLatency(
      async () => {
        const overlay = await repository.captureOverlay();
        expect(overlay.imageDataUrl?.startsWith("data:image/png;base64,")).toBe(true);
      },
      { samples: 20, warmup: 4 }
    );

    record("Visual QA overlay export byte encoding", "Infrastructure", metrics, { p50Ms: 83, p95Ms: 110, p99Ms: 220 }, "Isolates export byte-to-data-url work from pixel diffing.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 83, p95Ms: 110, p99Ms: 220 });
  });

  it("measures expanded provider pagination adapters", async () => {
    const metrics = await measureTailLatency(
      async () => {
        const asanaCoverage = await new AsanaTrackerAdapter(asanaPagingFetch()).getSprintCoverage({
          sprintName: "Sprint 12",
          linkedItemIds: ["A-1", "A-155"],
          connection: externalConnection("asana", { project: "project-1", token: "token" })
        });
        const linearCoverage = await new LinearTrackerAdapter(linearPagingFetch()).getSprintCoverage({
          sprintName: "Sprint 12",
          linkedItemIds: ["LIN-1", "linear-155"],
          connection: externalConnection("linear", { token: "token" })
        });
        const mondayCoverage = await new MondayTrackerAdapter(mondayPagingFetch()).getSprintCoverage({
          sprintName: "Sprint 12",
          linkedItemIds: ["M-1", "M-155"],
          connection: externalConnection("monday", { repository: "board-1", token: "token" })
        });
        const clickUpCoverage = await new ClickUpTrackerAdapter(clickUpPagingFetch()).getSprintCoverage({
          sprintName: "Sprint 12",
          linkedItemIds: ["C-1", "C-155"],
          connection: externalConnection("clickup", { repository: "list-1", token: "token" })
        });

        expect([
          asanaCoverage.totalItems,
          linearCoverage.totalItems,
          mondayCoverage.totalItems,
          clickUpCoverage.totalItems
        ]).toEqual([180, 180, 180, 180]);
      },
      { samples: 20, warmup: 4 }
    );

    record("Expanded provider pagination sweep", "Infrastructure", metrics, { p50Ms: 72, p95Ms: 95, p99Ms: 190 }, "Covers Asana, Linear, monday, and ClickUp multi-page coverage logic.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 72, p95Ms: 95, p99Ms: 190 });
  });

  it("measures task read-model merging for large development feeds", async () => {
    const item = trackedItemWithDevelopmentLinks(350);
    const feed = {
      itemId: item.id,
      pullRequests: Array.from({ length: 350 }, (_, index) => ({
        id: `PR-${index + 175}`,
        title: `Follow-up ${index}`,
        status: "open" as const,
        commitCount: index % 9
      })),
      commits: Array.from({ length: 350 }, (_, index) => ({
        sha: `feed-sha-${index + 175}`,
        message: `Feed commit ${index}`
      })),
      branches: Array.from({ length: 350 }, (_, index) => ({
        name: `feed/branch-${index + 175}`
      }))
    };

    const metrics = await measureTailLatency(
      () => {
        const readModel = buildTaskPanelReadModel(item, feed);
        expect(readModel.item.pullRequests.length).toBeGreaterThan(500);
        expect(readModel.developmentStatus.commitMessages.length).toBeGreaterThan(500);
      },
      { samples: 30, warmup: 5 }
    );

    record("Task read-model development-feed merge", "Application", metrics, { p50Ms: 27, p95Ms: 35, p99Ms: 70 }, "Checks merge/dedupe and badge/feed derivation for large PR, commit, and branch arrays.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 27, p95Ms: 35, p99Ms: 70 });
  });

  it("measures settings component-map parse, validation, and read-model stringify", async () => {
    const settings = {
      ...createDefaultSettings(),
      componentMap: largeComponentMap(900)
    };
    const componentMapJson = JSON.stringify(settings.componentMap.entries, null, 2);

    const metrics = await measureTailLatency(
      () => {
        const readModel = buildSettingsPanelReadModel(settings);
        const parsed = JSON.parse(componentMapJson) as ComponentMap["entries"];
        expect(readModel.componentMapJson.length).toBeGreaterThan(50_000);
        expect(parsed).toHaveLength(900);
      },
      { samples: 25, warmup: 5 }
    );

    record("Settings large component-map parse and stringify", "Application", metrics, { p50Ms: 53, p95Ms: 70, p99Ms: 140 }, "Covers large local-only configuration payloads stored through Figma clientStorage.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 53, p95Ms: 70, p99Ms: 140 });
  });

  it("measures rich acceptance-criteria rendering through the UI layer", async () => {
    const content = Array.from(
      { length: 220 },
      (_, index) =>
        `<p><strong>Rule ${index}</strong> <a href="https://example.test/${index}">Spec</a></p>`
    ).join("");

    const metrics = await measureTailLatency(
      () => {
        const view = render(<RichTextContent content={content} format="html" />);
        expect(screen.getByText("Rule 0")).toBeInTheDocument();
        expect(screen.getByText("Rule 39")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Show all acceptance criteria" }))
          .toBeInTheDocument();
        view.unmount();
      },
      { samples: 20, warmup: 4 }
    );

    record("Rich acceptance-criteria collapsed UI rendering", "UI", metrics, { p50Ms: 105, p95Ms: 140, p99Ms: 280 }, "Covers initial progressive rendering for large requirements text.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 105, p95Ms: 140, p99Ms: 280 });
  });

  it("decomposes rich acceptance-criteria parsing before React rendering", async () => {
    const content = Array.from(
      { length: 220 },
      (_, index) =>
        `<p onclick="alert(${index})"><strong>Rule ${index}</strong> <a href="https://example.test/${index}">Spec</a></p><script>bad()</script>`
    ).join("");

    const metrics = await measureTailLatency(
      () => {
        const document = new DOMParser().parseFromString(sanitizeRichText(content), "text/html");
        expect(document.body.querySelectorAll("p")).toHaveLength(220);
        expect(document.body.querySelector("script")).toBeNull();
      },
      { samples: 25, warmup: 5 }
    );

    record("Rich acceptance-criteria sanitize and DOM parse", "UI", metrics, { p50Ms: 60, p95Ms: 80, p99Ms: 160 }, "Separates HTML cleanup/parsing from React element creation.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 60, p95Ms: 80, p99Ms: 160 });
  });

  it("measures plain acceptance-criteria rendering as a UI baseline", async () => {
    const content = Array.from({ length: 220 }, (_, index) => `Rule ${index}: submit works.`).join(
      "\n"
    );

    const metrics = await measureTailLatency(
      () => {
        const view = render(<RichTextContent content={content} format="plain" />);
        expect(screen.getByText("Rule 0: submit works.")).toBeInTheDocument();
        expect(screen.getByText("Rule 39: submit works.")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Show all acceptance criteria" }))
          .toBeInTheDocument();
        view.unmount();
      },
      { samples: 20, warmup: 4 }
    );

    record("Plain acceptance-criteria collapsed UI rendering baseline", "UI", metrics, { p50Ms: 68, p95Ms: 90, p99Ms: 180 }, "Compares progressive plain React rendering against sanitized HTML rendering.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 68, p95Ms: 90, p99Ms: 180 });
  });

  it("measures source-control feed shaping for Git-style adapters", async () => {
    const { GitHubSourceControlAdapter, GitLabSourceControlAdapter, BitbucketSourceControlAdapter } =
      await import("@modules/task-management");

    const metrics = await measureTailLatency(
      async () => {
        const github = await new GitHubSourceControlAdapter(githubSourceFetch()).getDevelopmentFeed({
          itemId: "42",
          connection: externalSourceConnection("github", {
            repository: "figops/app",
            token: "token"
          })
        });
        const gitlab = await new GitLabSourceControlAdapter(gitlabSourceFetch()).getDevelopmentFeed({
          itemId: "42",
          connection: externalSourceConnection("gitlab", {
            repository: "figops/app",
            token: "token"
          })
        });
        const bitbucket = await new BitbucketSourceControlAdapter(bitbucketSourceFetch()).getDevelopmentFeed({
          itemId: "42",
          connection: externalSourceConnection("bitbucket-cloud", {
            repository: "figops/app",
            token: "token"
          })
        });

        expect(github.pullRequests).toHaveLength(20);
        expect(gitlab.commits).toHaveLength(20);
        expect(bitbucket.branches).toHaveLength(20);
      },
      { samples: 20, warmup: 4 }
    );

    record("Git-style source-control feed shaping", "Infrastructure", metrics, { p50Ms: 72, p95Ms: 95, p99Ms: 190 }, "Covers GitHub, GitLab, and Bitbucket PR/commit/branch response mapping.");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 72, p95Ms: 95, p99Ms: 190 });
  });

  it("produces a ranked hot-path diagnostics report", () => {
    expect(recordedHotPathEntries).toHaveLength(19);
    expect(recordedHotPathEntries.map((entry) => entry.name)).toContain(
      "Implementation matching with reversed large inputs"
    );
    expect(recordedHotPathEntries.map((entry) => entry.name)).toContain(
      "Expanded provider pagination sweep"
    );
  });
});

const recordedHotPathEntries: ReturnType<typeof recordPerformanceEntry>[] = [];

const record = (
  name: string,
  layer: string,
  metrics: Parameters<typeof recordPerformanceEntry>[0]["metrics"],
  budget: Parameters<typeof recordPerformanceEntry>[0]["budget"],
  notes?: string
) => {
  recordedHotPathEntries.push(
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

const designAstWithComponents = (count: number): DesignAst => ({
  sourceNodeIds: ["root"],
  warnings: [],
  roots: [
    {
      id: "root",
      kind: "layout",
      name: "Root",
      sourceType: "FRAME",
      tokens: [],
      layout: { direction: "column", padding: { top: 0, right: 0, bottom: 0, left: 0 } },
      children: Array.from({ length: count }, (_, index): DesignAstNode => ({
        id: `design-${index}`,
        kind: "component",
        name: `Mapped Component ${index}`,
        sourceType: "INSTANCE",
        tokens: [],
        children: [],
        component: {
          figmaComponentName: `Mapped Component ${index}`,
          targetComponentName: `MappedComponent${index}`,
          defaultProps: { label: `Button ${index}` },
          variants: [{ name: "Variant", value: "Primary" }]
        }
      }))
    }
  ]
});

const domSnapshotSource = (count: number): string =>
  Array.from(
    { length: count },
    (_, index) =>
      `<button data-component="MappedComponent${index}" data-label="Button ${index}" data-variant="Secondary" data-token-fills="Color/${index}:#ffffff" data-layout-gap="${index % 8}" data-state-disabled="false">Button ${index}</button>`
  ).join("\n");

const frameworkSources = (count: number) => [
  {
    sourceId: "react-source",
    sourceKind: "react" as const,
    source: Array.from({ length: count }, (_, index) => `<MappedComponent${index} label="Button ${index}" />`).join("\n")
  },
  {
    sourceId: "vue-source",
    sourceKind: "vue" as const,
    source: Array.from({ length: count }, (_, index) => `<MappedComponent${index} :count="${index}" />`).join("\n")
  },
  {
    sourceId: "svelte-source",
    sourceKind: "svelte" as const,
    source: Array.from({ length: count }, (_, index) => `<MappedComponent${index} count={${index}} />`).join("\n")
  },
  {
    sourceId: "angular-source",
    sourceKind: "angular" as const,
    source: Array.from({ length: count }, (_, index) => `<mapped-component-${index} [count]="${index}" />`).join("\n")
  },
  {
    sourceId: "razor-source",
    sourceKind: "razor" as const,
    source: Array.from({ length: count }, (_, index) => `<MappedComponent${index} Count="${index}" />`).join("\n")
  },
  {
    sourceId: "storybook-source",
    sourceKind: "storybook" as const,
    source: `export const Many = { args: { variant: "Primary" }, render: () => <>${Array.from(
      { length: count },
      (_, index) => `<MappedComponent${index} />`
    ).join("")}</>, parameters: {} };`
  }
];

const largeMappedSnapshot = (count: number): SelectionSnapshot => ({
  selectedNodeIds: ["root"],
  nodes: [
    {
      id: "root",
      name: "Large Target Sweep",
      type: "FRAME",
      layoutMode: "VERTICAL",
      itemSpacing: 8,
      children: Array.from({ length: count }, (_, index): SelectionNodeSnapshot => ({
        id: `node-${index}`,
        name: `Mapped Component ${index}`,
        type: "INSTANCE",
        componentName: `Mapped Component ${index}`,
        componentProperties: {
          Variant: { type: "VARIANT", value: "Primary" },
          Disabled: { type: "BOOLEAN", value: false },
          Label: { type: "TEXT", value: `Button ${index}` }
        },
        boundVariables: { fills: `Color/${index}` },
        fills: [{ type: "SOLID", color: { r: 0.2, g: 0.3, b: 0.4 } }]
      }))
    }
  ]
});

const largeComponentMap = (count: number): ComponentMap => ({
  entries: Array.from({ length: count }, (_, index) => ({
    figmaComponentName: `Mapped Component ${index}`,
    targetComponentName: `MappedComponent${index}`,
    framework: index % 2 === 0 ? "reactJsx" : undefined,
    defaultProps: {
      variant: "Primary",
      index
    },
    imports: [`import { MappedComponent${index} } from "./components";`]
  }))
});

const fakeFigmaNodes = (count: number) =>
  Array.from({ length: count }, (_, index) => {
    const devResources: { url: string; name: string }[] = [];
    return {
      id: `figma-node-${index}`,
      type: "FRAME",
      devStatus: null,
      setPluginData: vi.fn(),
      setRelaunchData: vi.fn(),
      getDevResourcesAsync: vi.fn(async () => devResources),
      addDevResourceAsync: vi.fn(async (url: string, name: string) => {
        devResources.push({ url, name });
      })
    };
  }) as unknown as Array<SceneNode & {
    readonly setPluginData: ReturnType<typeof vi.fn>;
    readonly setRelaunchData: ReturnType<typeof vi.fn>;
    readonly getDevResourcesAsync: ReturnType<typeof vi.fn>;
    readonly addDevResourceAsync: ReturnType<typeof vi.fn>;
  }>;

const trackedItemWithDevelopmentLinks = (count: number) => ({
  provider: "azure-devops" as const,
  id: "42",
  key: "US-42",
  title: "Checkout",
  state: "Ready",
  comments: [],
  links: Array.from({ length: count }, (_, index) => `https://ado.example.test/work/${index}`),
  pullRequests: Array.from({ length: count }, (_, index) => ({
    id: String(index),
    title: `PR ${index}`,
    status: index % 3 === 0 ? "merged" as const : "open" as const,
    url: `https://git.example.test/pr/${index}`,
    commitCount: index % 7
  })),
  commits: Array.from({ length: count }, (_, index) => ({
    sha: `sha-${index}`,
    message: `Commit ${index}`,
    url: `https://git.example.test/commit/${index}`
  })),
  branches: Array.from({ length: count }, (_, index) => ({
    name: `feature/branch-${index}`,
    url: `https://git.example.test/branch/${index}`
  })),
  capabilities: createDefaultCapabilities()
});

const externalConnection = (
  provider: "asana" | "clickup" | "linear" | "monday",
  profile: Record<string, string>
) => ({
  provider,
  profile
});

const externalSourceConnection = (
  provider: "bitbucket-cloud" | "github" | "gitlab",
  profile: Record<string, string>
) => ({
  provider,
  profile
});

const successfulResponse = (body: unknown) => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => body
});

const asanaPagingFetch = (): FetchLike => {
  let page = 0;
  return vi.fn(async () => {
    const items = coverageItems("A", page, 60).map((item) => ({
      gid: item.id,
      memberships: [{ section: { name: "Sprint 12" } }]
    }));
    page += 1;
    return successfulResponse({
      data: items,
      next_page: page < 3 ? { offset: `page-${page}` } : null
    });
  }) as unknown as FetchLike;
};

const linearPagingFetch = (): FetchLike => {
  let page = 0;
  return vi.fn(async () => {
    const nodes = coverageItems("LIN", page, 60).map((item) => ({
      id: `linear-${item.number}`,
      identifier: item.id
    }));
    page += 1;
    return successfulResponse({
      data: {
        issues: {
          nodes,
          pageInfo: {
            hasNextPage: page < 3,
            endCursor: page < 3 ? `cursor-${page}` : null
          }
        }
      }
    });
  }) as unknown as FetchLike;
};

const mondayPagingFetch = (): FetchLike => {
  let page = 0;
  return vi.fn(async () => {
    const items = coverageItems("M", page, 60).map((item) => ({
      id: item.id,
      group: { title: "Sprint 12" }
    }));
    page += 1;
    return successfulResponse({
      data:
        page === 1
          ? { boards: [{ items_page: { cursor: "cursor-1", items } }] }
          : { next_items_page: { cursor: page < 3 ? `cursor-${page}` : null, items } }
    });
  }) as unknown as FetchLike;
};

const clickUpPagingFetch = (): FetchLike => {
  let page = 0;
  return vi.fn(async () => {
    const tasks = page < 3
      ? coverageItems("C", page, 60).map((item) => ({ id: item.id, archived: false }))
      : [];
    page += 1;
    return successfulResponse({ tasks });
  }) as unknown as FetchLike;
};

const coverageItems = (prefix: string, page: number, pageSize: number) =>
  Array.from({ length: pageSize }, (_value, index) => {
    const number = page * pageSize + index;
    return {
      id: `${prefix}-${number}`,
      number
    };
  });

const githubSourceFetch = (): FetchLike =>
  vi.fn(async (input) => {
    const url = String(input);
    if (url.includes("/pulls")) return successfulResponse(githubPulls());
    if (url.includes("/commits")) return successfulResponse(githubCommits());
    return successfulResponse(githubBranches());
  }) as unknown as FetchLike;

const gitlabSourceFetch = (): FetchLike =>
  vi.fn(async (input) => {
    const url = String(input);
    if (url.includes("merge_requests")) return successfulResponse(gitlabMergeRequests());
    if (url.includes("repository/commits")) return successfulResponse(gitlabCommits());
    return successfulResponse(gitlabBranches());
  }) as unknown as FetchLike;

const bitbucketSourceFetch = (): FetchLike =>
  vi.fn(async (input) => {
    const url = String(input);
    if (url.includes("pullrequests")) return successfulResponse({ values: bitbucketPullRequests() });
    if (url.includes("commits")) return successfulResponse({ values: bitbucketCommits() });
    return successfulResponse({ values: bitbucketBranches() });
  }) as unknown as FetchLike;

const githubPulls = () =>
  Array.from({ length: 20 }, (_, index) => ({
    number: index,
    title: `PR ${index}`,
    html_url: `https://github.example.test/pr/${index}`,
    state: index % 2 === 0 ? "open" : "closed",
    merged_at: index % 2 === 0 ? null : "2026-01-01T00:00:00Z",
    commits: index + 1
  }));

const githubCommits = () =>
  Array.from({ length: 20 }, (_, index) => ({
    sha: `gh-${index}`,
    html_url: `https://github.example.test/commit/${index}`,
    commit: {
      message: `GitHub commit ${index}`,
      author: { name: "Ada", date: "2026-01-01T00:00:00Z" }
    }
  }));

const githubBranches = () =>
  Array.from({ length: 20 }, (_, index) => ({
    name: `feature/github-${index}`,
    commit: { sha: `gh-${index}` }
  }));

const gitlabMergeRequests = () =>
  Array.from({ length: 20 }, (_, index) => ({
    iid: index,
    title: `MR ${index}`,
    web_url: `https://gitlab.example.test/mr/${index}`,
    state: index % 2 === 0 ? "opened" : "merged"
  }));

const gitlabCommits = () =>
  Array.from({ length: 20 }, (_, index) => ({
    id: `gl-${index}`,
    title: `GitLab commit ${index}`,
    author_name: "Ada",
    created_at: "2026-01-01T00:00:00Z",
    web_url: `https://gitlab.example.test/commit/${index}`
  }));

const gitlabBranches = () =>
  Array.from({ length: 20 }, (_, index) => ({
    name: `feature/gitlab-${index}`,
    web_url: `https://gitlab.example.test/branch/${index}`,
    commit: { id: `gl-${index}` }
  }));

const bitbucketPullRequests = () =>
  Array.from({ length: 20 }, (_, index) => ({
    id: index,
    title: `Bitbucket PR ${index}`,
    state: index % 2 === 0 ? "OPEN" : "MERGED",
    links: { html: { href: `https://bitbucket.example.test/pr/${index}` } }
  }));

const bitbucketCommits = () =>
  Array.from({ length: 20 }, (_, index) => ({
    hash: `bb-${index}`,
    message: `Bitbucket commit ${index}`,
    author: { raw: "Ada" },
    date: "2026-01-01T00:00:00Z",
    links: { html: { href: `https://bitbucket.example.test/commit/${index}` } }
  }));

const bitbucketBranches = () =>
  Array.from({ length: 20 }, (_, index) => ({
    name: `feature/bitbucket-${index}`,
    target: { hash: `bb-${index}` },
    links: { html: { href: `https://bitbucket.example.test/branch/${index}` } }
  }));
