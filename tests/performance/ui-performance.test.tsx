import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Profiler, type ProfilerOnRenderCallback } from "react";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import { createDefaultSettings } from "@modules/settings-management/Domain/Settings";
import { CodeGenerationPanel } from "@modules/code-generation/UI/CodeGenerationPanel";
import type {
  ComponentContract,
  GeneratedSnippet,
  HandoffPreparationReadModel,
  TokenInspectionReference
} from "@modules/code-generation/PublicAPI/contracts";
import { implementationSourceFingerprint } from "@modules/implementation-intake/UI/implementationIntakeQueryOptions";
import { ImplementationIntakePanel } from "@modules/implementation-intake/UI/ImplementationIntakePanel";
import type {
  ComponentWorkbenchReadModel,
  ImplementationComparisonResult
} from "@modules/implementation-intake/PublicAPI/contracts";
import { ConnectionDiagnosticsPanel } from "@modules/settings-management/UI/SettingsPanelDiagnosticsSections";
import type {
  ConnectionDiagnostics,
  RuntimeCapabilityCheck
} from "@modules/settings-management/PublicAPI/contracts";
import { RichTextContent } from "@modules/task-management/UI/RichTextContent";
import { TaskPanelView } from "@modules/task-management/UI/TaskPanelView";
import type { TaskPanelController } from "@modules/task-management/UI/TaskPanelTypes";
import type {
  TaskAuditEventKindDto,
  TaskItemDto,
  TaskLocalAuditTimelineEntryDto,
  TaskOutboxEntryStatusDto,
  TaskQueuedWriteReadModelDto
} from "@modules/task-management/PublicAPI/contracts";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import { VirtualList, type VirtualListItemProps } from "@core/ui/VirtualList";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import {
  expectTailLatencyWithinBudget,
  measureTailLatency
} from "./latencyBudget";
import {
  formatPerformanceReport,
  recordPerformanceEntry,
  writePerformanceReport
} from "./performanceReport";

describe("UI perceived-performance diagnostics", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterAll(() => {
    writePerformanceReport(recordedUiEntries, {
      directory: "reports/performance",
      basename: "ui-latest"
    });
  });

  it("measures render-heavy task panel state with stale data, rich text, and local sync queues", async () => {
    installMeasuredResizeObserver();
    const controller = largeTaskPanelController();

    const metrics = await measureTailLatency(
      () => {
        const view = render(<TaskPanelView controller={controller} />);

        expect(screen.getByRole("status", { name: "Provider data freshness" }))
          .toHaveTextContent("Task data stale");
        expect(screen.getByRole("region", { name: "Pending sync" }))
          .toHaveTextContent("80 items need attention");
        expect(screen.getByRole("region", { name: "Local audit timeline" }))
          .toHaveTextContent("80 events");
        expect(screen.getByText("Commit 0")).toBeInTheDocument();
        expect(screen.queryByText("Commit 89")).not.toBeInTheDocument();
        expect(screen.queryByText("PR #539")).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Show all acceptance criteria" }))
          .toBeInTheDocument();
        expect(screen.getByText("Sync action in progress.")).toBeInTheDocument();

        view.unmount();
      },
      { samples: 20, warmup: 3 }
    );

    record(
      "Task panel stale local-sync render",
      "UI",
      metrics,
      { p50Ms: 195, p95Ms: 260, p99Ms: 420 },
      "Covers stale badges, queued-write controls, audit timeline, rich text, PRs, and commit feed."
    );
    expectTailLatencyWithinBudget(metrics, { p50Ms: 195, p95Ms: 260, p99Ms: 420 });
  });

  it("measures expanded rich acceptance-criteria rendering after progressive disclosure", async () => {
    const content = richAcceptanceCriteriaHtml(140);

    const metrics = await measureTailLatency(
      () => {
        const view = render(<RichTextContent content={content} format="html" />);

        expect(screen.getByText("Rule 0")).toBeInTheDocument();
        expect(screen.queryByText("Rule 139")).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Show all acceptance criteria" }));
        expect(screen.getByText("Rule 139")).toBeInTheDocument();
        expect(screen.queryByText("bad()")).not.toBeInTheDocument();

        view.unmount();
      },
      { samples: 20, warmup: 3 }
    );

    record(
      "Rich acceptance-criteria expand render",
      "UI",
      metrics,
      { p50Ms: 135, p95Ms: 180, p99Ms: 320 },
      "Covers sanitized HTML parsing plus the expanded React node path after the collapsed first paint."
    );
    expectTailLatencyWithinBudget(metrics, { p50Ms: 135, p95Ms: 180, p99Ms: 320 });
  });

  it("measures degraded provider diagnostics with a large capability table", async () => {
    const diagnostics = largeConnectionDiagnostics();

    const metrics = await measureTailLatency(
      () => {
        const view = render(<ConnectionDiagnosticsPanel diagnostics={diagnostics} />);

        expect(screen.getByRole("alert")).toHaveTextContent("Needs attention");
        expect(screen.getByRole("table", { name: "Capability matrix" })).toBeInTheDocument();
        expect(screen.getAllByRole("row")).toHaveLength(10);
        expect(screen.getByText("Manifest domain 0")).toBeInTheDocument();

        view.unmount();
      },
      { samples: 20, warmup: 3 }
    );

    record(
      "Settings diagnostics large capability matrix",
      "UI",
      metrics,
      { p50Ms: 270, p95Ms: 360, p99Ms: 520 },
      "Covers degraded setup rows plus TanStack Table rendering for provider capability diagnostics."
    );
    expectTailLatencyWithinBudget(metrics, { p50Ms: 270, p95Ms: 360, p99Ms: 520 });
  });

  it(
    "measures codegen handoff preparation with large virtual lists and contract tables",
    async () => {
      const readModel = largeHandoffPreparationReadModel(180);

      const metrics = await measureTailLatency(
        () => {
          const queryClient = createFigOpsQueryClient();
          queryClient.setQueryData(figOpsQueryKeys.settings.active, reactCodegenSettings());
          queryClient.setQueryData(
            figOpsQueryKeys.codegen.handoffPreparation("reactJsx"),
            readModel
          );
          const view = render(
            <QueryClientProvider client={queryClient}>
              <CodeGenerationPanel bridge={emptyBridge()} />
            </QueryClientProvider>
          );

          expect(screen.getByRole("region", { name: "Handoff preparation" }))
            .toBeInTheDocument();
          const handoff = screen.getByRole("region", { name: "Handoff preparation" });
          const tokenDetails = within(handoff).getByTestId("handoff-token-details");
          const contracts = within(handoff).getByTestId("handoff-component-contracts");
          const handoffPackage = within(handoff).getByTestId("handoff-package-details");

          fireEvent.click(within(tokenDetails).getByText("Token details"));
          fireEvent.click(within(contracts).getByText("Component contracts"));
          fireEvent.click(within(handoffPackage).getByText("Handoff Package"));

          expect(within(contracts).getByRole("table", { name: "Component Contracts" }))
            .toBeInTheDocument();
          expect(within(tokenDetails).getByText("Token Inspector")).toBeInTheDocument();
          expect(within(tokenDetails).getByText("180 references")).toBeInTheDocument();
          expect(within(tokenDetails).getByText("Token remap review")).toBeInTheDocument();
          expect(within(handoffPackage).getByText("Handoff Package")).toBeInTheDocument();

          view.unmount();
        },
        { samples: 20, warmup: 3 }
      );

      record(
        "Codegen handoff preparation render",
        "UI",
        metrics,
        { p50Ms: 390, p95Ms: 520, p99Ms: 760 },
        "Covers token references, readiness gaps, token sets, remap intents, docs, tables, and artifact lists."
      );
      expectTailLatencyWithinBudget(metrics, { p50Ms: 390, p95Ms: 520, p99Ms: 760 });
    },
    10_000
  );

  it("guards large VirtualList rendering to visible rows plus overscan", async () => {
    installMeasuredResizeObserver();
    const items = Array.from({ length: 500 }, (_, index) => ({
      id: `row-${index}`,
      label: `Virtual row ${index}`
    }));

    const metrics = await measureTailLatency(
      () => {
        let itemRenderCount = 0;
        const CountedItem = ({
          item
        }: VirtualListItemProps<(typeof items)[number], undefined>) => {
          itemRenderCount += 1;
          return <span>{item.label}</span>;
        };
        const view = render(
          <VirtualList
            estimateSize={() => 32}
            getKey={(item) => item.id}
            itemComponent={CountedItem}
            items={items}
            maxHeight={320}
            overscan={4}
          />
        );

        expect(itemRenderCount).toBeGreaterThan(0);
        expect(itemRenderCount).toBeLessThanOrEqual(24);
        expect(screen.queryByText("Virtual row 499")).not.toBeInTheDocument();

        view.unmount();
      },
      { samples: 20, warmup: 3 }
    );

    record(
      "VirtualList visible-row rendering guard",
      "UI",
      metrics,
      { p50Ms: 34, p95Ms: 45, p99Ms: 90 },
      "Ensures large UI lists do not render every item when ResizeObserver-backed virtualization is available."
    );
    expectTailLatencyWithinBudget(metrics, { p50Ms: 34, p95Ms: 45, p99Ms: 90 });
  });

  it("keeps implementation intake workbench rendering bounded for large grouped differences", async () => {
    const queryClient = createFigOpsQueryClient();
    queryClient.setQueryData(
      figOpsQueryKeys.implementationIntake.comparison(
        "jsx",
        implementationSourceFingerprint("")
      ),
      largeImplementationComparisonResult(180)
    );
    queryClient.setQueryData(
      figOpsQueryKeys.implementationIntake.workbench(
        "jsx",
        implementationSourceFingerprint("")
      ),
      largeComponentWorkbenchReadModel(120)
    );
    const bridge = implementationWorkbenchBridge(largeComponentWorkbenchReadModel(120));

    const metrics = await measureTailLatency(
      () => {
        const view = render(
          <QueryClientProvider client={queryClient}>
            <ImplementationIntakePanel bridge={bridge} />
          </QueryClientProvider>
        );

        expect(screen.getByText("Design differences")).toBeInTheDocument();
        expect(screen.getByRole("group", { name: "Component 0 review" }))
          .toBeInTheDocument();
        expect(screen.queryByRole("group", { name: "Component 44 review" }))
          .not.toBeInTheDocument();

        view.unmount();
      },
      { samples: 20, warmup: 3 }
    );

    record(
      "Implementation intake grouped differences render",
      "UI",
      metrics,
      { p50Ms: 225, p95Ms: 300, p99Ms: 440 },
      "Covers grouped review fieldsets and cached workbench data without provider/backend work."
    );
    expectTailLatencyWithinBudget(metrics, { p50Ms: 225, p95Ms: 300, p99Ms: 440 });
  });

  it("keeps codegen analyze invalidation to one bridge read and bounded render commits", async () => {
    const readModel = largeHandoffPreparationReadModel(60);

    const metrics = await measureTailLatency(
      async () => {
        const queryClient = createFigOpsQueryClient();
        queryClient.setQueryData(figOpsQueryKeys.settings.active, reactCodegenSettings());
        const send = vi.fn(async <TResponse,>(message: { readonly type: string }) => {
          if (message.type === "codegen.getHandoffPreparation") {
            return readModel as TResponse;
          }

          if (message.type === "settings.getActiveSettings") {
            return reactCodegenSettings() as TResponse;
          }

          return undefined as TResponse;
        });
        const bridge: PluginBridgeClient = {
          send: send as unknown as PluginBridgeClient["send"],
          publish: vi.fn()
        };
        let commitCount = 0;
        const onRender: ProfilerOnRenderCallback = () => {
          commitCount += 1;
        };
        const view = render(
          <QueryClientProvider client={queryClient}>
            <Profiler id="codegen-analyze" onRender={onRender}>
              <CodeGenerationPanel bridge={bridge} />
            </Profiler>
          </QueryClientProvider>
        );

        fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));
        expect(await screen.findByText("Selection analyzed.")).toBeInTheDocument();

        expect(send.mock.calls.filter(([message]) =>
          message.type === "codegen.getHandoffPreparation"
        )).toHaveLength(1);
        expect(commitCount).toBeLessThanOrEqual(8);

        view.unmount();
      },
      { samples: 20, warmup: 3 }
    );

    record(
      "Codegen analyze invalidation render-count guard",
      "UI",
      metrics,
      { p50Ms: 195, p95Ms: 260, p99Ms: 460 },
      "Covers query invalidation behavior and React commit count for a user-triggered analysis."
    );
    expectTailLatencyWithinBudget(metrics, { p50Ms: 195, p95Ms: 260, p99Ms: 460 });
  });

  it("produces a ranked UI diagnostics report", () => {
    const report = formatPerformanceReport(recordedUiEntries);

    expect(recordedUiEntries).toHaveLength(7);
    expect(report).toContain("Task panel stale local-sync render");
    expect(report).toContain("Codegen analyze invalidation render-count guard");
    expect(report).toContain("VirtualList visible-row rendering guard");
  });
});

const recordedUiEntries: ReturnType<typeof recordPerformanceEntry>[] = [];

const record = (
  name: string,
  layer: string,
  metrics: Parameters<typeof recordPerformanceEntry>[0]["metrics"],
  budget: Parameters<typeof recordPerformanceEntry>[0]["budget"],
  notes: string
) => {
  recordedUiEntries.push(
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

const reactCodegenSettings = () => ({
  ...createDefaultSettings(),
  defaultFramework: "reactJsx" as const
});

const largeTaskPanelController = (): TaskPanelController => ({
  auditTimeline: {
    fileKey: "current-file",
    entries: auditEntries(80),
    hasEntries: true
  },
  branchName: "",
  comment: "",
  coverage: {
    provider: "azure-devops",
    sprintName: "Sprint 42",
    totalItems: 420,
    linkedItems: 260,
    unlinkedItems: 160,
    coveragePercent: 62,
    freshness: {
      isStale: true,
      message: "Showing last-known sprint coverage because Azure DevOps could not be reached.",
      providerUnreachable: true,
      source: "last-known"
    }
  },
  disabledActions: {
    loadCoverage: false,
    pushSpec: false,
    pushStatus: false,
    syncCanvas: false
  },
  feed: {
    itemId: "UX-42",
    pullRequests: [],
    commits: Array.from({ length: 90 }, (_, index) => ({
      sha: `feed-${index}`,
      message: `Commit ${index}`
    })),
    branches: []
  },
  freshnessBadges: [
    {
      label: "Task data stale",
      message: "Showing last-known task data because Azure DevOps could not be reached.",
      tone: "warning"
    },
    {
      label: "Source control stale",
      message: "Showing last-known source-control data because GitHub could not be reached.",
      tone: "warning"
    }
  ],
  isBranchInputDisabled: false,
  isBranchSubmitDisabled: true,
  isCommentInputDisabled: false,
  isCommentSubmitDisabled: true,
  isFetchDisabled: false,
  isLifecycleStateDisabled: false,
  isLifecyclePushDisabled: false,
  isLinkDisabled: false,
  item: largeTaskItem(),
  itemId: "UX-42",
  lifecycleState: "ready",
  message: "Queued writes are waiting for plugin sync.",
  onBranchChange: vi.fn(),
  onCommentChange: vi.fn(),
  onCopyAuditDiagnostics: vi.fn(),
  onCopyQueuedDiagnostics: vi.fn(),
  onDiscardQueuedWrite: vi.fn(),
  onFetch: vi.fn(),
  onItemIdChange: vi.fn(),
  onLifecycleStateChange: vi.fn(),
  onLinkSelection: vi.fn(),
  onLoadCoverage: vi.fn(),
  onPushLifecycle: vi.fn(),
  onPushSpec: vi.fn(),
  onPushStatus: vi.fn(),
  onRetryQueuedWrite: vi.fn(),
  onSprintNameChange: vi.fn(),
  onSubmitBranch: vi.fn(),
  onSubmitComment: vi.fn(),
  onSyncCanvas: vi.fn(),
  outboxReadModel: {
    entries: queuedWrites(80),
    hasQueuedWrites: true,
    openPluginToSyncMessage:
      "Open this Figma file and run the plugin to retry pending sync items."
  },
  pendingQueueEntryIds: new Set(["queued-0"]),
  sprintName: "Sprint 42"
});

const largeTaskItem = (): TaskItemDto => ({
  provider: "azure-devops",
  id: "UX-42",
  key: "UX-42",
  title: "Checkout redesign handoff",
  state: "Ready for QA",
  handoffStatus: "Design handoff ready",
  acceptanceCriteria: {
    format: "html",
    content: richAcceptanceCriteriaHtml(90)
  },
  comments: [],
  pullRequests: Array.from({ length: 40 }, (_, index) => ({
    id: `${500 + index}`,
    title: `Checkout PR ${index}`,
    status: index % 3 === 0 ? "merged" : "open",
    commitCount: index % 9
  })),
  commits: [],
  branches: [],
  links: [],
  capabilities: {
    canReadComments: true,
    canWriteComments: true,
    canReadPullRequests: true,
    canReadCommits: true,
    canReadBranches: true,
    canPushDesignSpec: true,
    canPushHandoffStatus: true
  }
});

const queuedWrites = (count: number): readonly TaskQueuedWriteReadModelDto[] =>
  Array.from({ length: count }, (_, index) => {
    const status: TaskOutboxEntryStatusDto = index % 4 === 0 ? "failed" : "retrying";
    return {
      id: `queued-${index}`,
      operationLabel: `Comment on UX-${index}`,
      status,
      statusLabel: status === "failed" ? "failed" : "retrying",
      attemptLabel: `${index % 5} attempts`,
      canRetry: status === "failed",
      canDiscard: true,
      lastError: status === "failed" ? "Provider unavailable. Credentials redacted." : undefined,
      nextAttemptAt: status === "retrying" ? "2026-06-07T12:00:00.000Z" : undefined,
      redactedFieldLabels: ["token", "comment.body"],
      safeDiagnostic: `operation=comment id=queued-${index} token=[redacted]`
    };
  });

const auditEntries = (count: number): readonly TaskLocalAuditTimelineEntryDto[] =>
  Array.from({ length: count }, (_, index) => {
    const kinds: readonly TaskAuditEventKindDto[] = [
      "link",
      "comment",
      "spec",
      "status",
      "qa",
      "retry",
      "discard"
    ];
    const kind = kinds[index % kinds.length] ?? "link";
    return {
      kind,
      kindLabel: `${kind} event`,
      tone: index % 3 === 0 ? "warning" : "info",
      occurredAt: `2026-06-07T12:${String(index % 60).padStart(2, "0")}:00.000Z`,
      summary: `Local audit event ${index}`,
      itemId: `UX-${index}`,
      nodeId: `node-${index}`,
      correlationId: `corr-${index}`,
      metadata: { index },
      safeDiagnostic: `audit=${index} token=[redacted]`
    };
  });

const richAcceptanceCriteriaHtml = (count: number): string =>
  Array.from(
    { length: count },
    (_, index) =>
      `<p onclick="bad()"><strong>Rule ${index}</strong> <a href="https://example.test/spec/${index}">Spec ${index}</a></p>`
  ).join("") + "<script>bad()</script>";

const largeConnectionDiagnostics = (): ConnectionDiagnostics => ({
  provider: "github-enterprise-server",
  providerLabel: "GitHub Enterprise Server",
  ready: false,
  checks: Array.from({ length: 24 }, (_, index) => ({
    code: `manifest-${index}`,
    label: `Manifest domain ${index}`,
    severity: index % 3 === 0 ? "error" : "warning",
    message: `Provider setup issue ${index}.`,
    fix: "Add the explicit enterprise host to the packaged manifest."
  })),
  providerDiagnostics: {
    provider: "github-enterprise-server",
    probeMode: "plugin-deep",
    pluginChecks: Array.from({ length: 18 }, (_, index) => `Read capability ${index}.`),
    requiredScopes: Array.from({ length: 12 }, (_, index) => `scope-${index}`),
    backendAssistedChecks: Array.from(
      { length: 10 },
      (_, index) => `Backend-assisted write probe ${index}.`
    )
  },
  capabilities: Array.from({ length: 320 }, (_, index): RuntimeCapabilityCheck => {
    const capabilities: readonly RuntimeCapabilityCheck["capability"][] = [
      "canReadItems",
      "canWriteComments",
      "canPushDesignSpec",
      "canPushHandoffStatus",
      "canReadPullRequests",
      "canReadCommits",
      "canReadBranches",
      "canLinkBranches",
      "canPublishDocs"
    ];
    const status = index % 5 === 0 ? "permission-denied" : "available";
    return {
      capability: capabilities[index % capabilities.length] ?? "canReadItems",
      implemented: true,
      permitted: status === "available",
      status
    };
  })
});

const largeHandoffPreparationReadModel = (count: number): HandoffPreparationReadModel => ({
  tokenInspection: {
    selectedNodeIds: ["root"],
    references: tokenReferences(count),
    summary: {
      totalReferences: count,
      missingTokenWarnings: 24,
      implementationMismatches: 16
    }
  },
  readiness: {
    score: 72,
    coverage: {
      breakpoints: ["desktop", "tablet", "mobile"],
      mappedComponents: count - 20,
      totalComponents: count,
      taggedInteractiveNodes: count - 40,
      tokenizedNodes: count,
      totalTokenWarnings: 24
    },
    gaps: Array.from({ length: count }, (_, index) => ({
      kind: index % 2 === 0 ? "component-map" : "token",
      nodeId: `node-${index}`,
      message: `Readiness gap ${index}`
    }))
  },
  componentContracts: componentContracts(count),
  generationProfile: {
    id: "react",
    framework: "reactJsx",
    importStyle: "named",
    accessibility: Array.from({ length: 12 }, (_, index) => `Accessibility rule ${index}`),
    tokenNaming: "kebab"
  },
  snippet: generatedSnippet(count),
  publishReview: {
    summary: "Large publish review ready for designer confirmation.",
    diff: [],
    rawPayload: {},
    providerTarget: {
      provider: "github",
      destination: "figops/app",
      branch: "handoff/checkout",
      pullRequestId: "42"
    },
    commitNote: "Publish checkout handoff.",
    outboxDraft: {
      operation: "publish-design-spec-review",
      payload: {}
    }
  },
  artifactBundle: {
    id: "handoff-large",
    files: Array.from({ length: count }, (_, index) => ({
      kind: "tokens",
      path: `handoff/file-${index}.tokens.json`,
      content: `{"index":${index}}`
    })),
    sourceControlTarget: {
      provider: "github",
      repository: "figops/app",
      branch: "handoff/checkout"
    }
  },
  deliveryProfile: {
    id: "delivery",
    tokenFile: "tokens/figops.json",
    styleDictionary: {
      transforms: ["attribute/cti", "name/kebab", "color/css"],
      platforms: ["css", "ios", "android"]
    }
  },
  tokenSetSummary: {
    handoffScope: "Checkout flow",
    sets: Array.from({ length: count }, (_, index) => ({
      name: `Token/${index}`,
      tokenCount: index + 1,
      nodeCount: Math.max(1, index % 12)
    }))
  },
  themeModeCoverage: {
    requiredModes: ["light", "dark", "high-contrast"],
    coveredModes: ["light"],
    missing: Array.from({ length: count }, (_, index) => ({
      tokenName: `Token/${index}`,
      modes: ["dark", "high-contrast"]
    })),
    complete: false
  },
  tokenRemapIntents: Array.from({ length: count }, (_, index) => ({
    id: `remap-${index}`,
    nodeId: `node-${index}`,
    property: "fills",
    fromToken: `Legacy/${index}`,
    toToken: `Token/${index}`,
    reason: "Mapped to the maintained design-system token.",
    approved: index % 3 === 0,
    destructiveCanvasRewrite: false
  })),
  livingTokenDocumentation: {
    title: "Living token documentation",
    markdown: Array.from({ length: 80 }, (_, index) => `Token ${index}`).join("\n")
  },
  designSystemReleaseDocumentation: {
    title: "Release documentation",
    markdown: Array.from({ length: 80 }, (_, index) => `Release note ${index}`).join("\n")
  }
});

const tokenReferences = (count: number): readonly TokenInspectionReference[] =>
  Array.from({ length: count }, (_, index) => ({
    nodeId: `node-${index}`,
    nodeName: `Layer ${index}`,
    property: index % 2 === 0 ? "fills" : "strokes",
    tokenName: `Token/${index}`,
    fallbackValue: index % 2 === 0 ? "#3366ff" : "#ff6633",
    depth: index % 8,
    implementationStatus: index % 5 === 0 ? "mismatch" : "match",
    implementationValue: index % 5 === 0 ? "#000000" : undefined
  }));

const componentContracts = (count: number): readonly ComponentContract[] =>
  Array.from({ length: count }, (_, index) => ({
    figmaComponentName: `Figma Component ${index}`,
    targetComponentName: `Component${index}`,
    framework: "reactJsx",
    imports: [`import { Component${index} } from "./components";`],
    props: {
      variant: "primary",
      disabled: false,
      index
    },
    variants: [{ name: "Variant", value: "Primary" }],
    snippets: [
      {
        language: "tsx",
        code: `<Component${index} variant="primary" />`
      }
    ],
    sourceEvidence: [`node-${index}`]
  }));

const generatedSnippet = (count: number): GeneratedSnippet => ({
  title: "Checkout snippet",
  language: "TYPESCRIPT",
  code: Array.from({ length: count }, (_, index) => `<Component${index} />`).join("\n"),
  framework: "reactJsx",
  fileExtension: ".tsx",
  imports: ["import { Checkout } from './Checkout';"],
  sourceNodeIds: Array.from({ length: count }, (_, index) => `node-${index}`)
});

const installMeasuredResizeObserver = () => {
  const rect = {
    bottom: 320,
    height: 320,
    left: 0,
    right: 640,
    top: 0,
    width: 640,
    x: 0,
    y: 0,
    toJSON: () => ({})
  } satisfies DOMRectReadOnly;

  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => rect);
  vi.stubGlobal(
    "ResizeObserver",
    class ResizeObserver {
      constructor(
        private readonly callback: ResizeObserverCallback
      ) {}

      observe(target: Element) {
        this.callback(
          [
            {
              target,
              contentRect: rect,
              borderBoxSize: [{ blockSize: 320, inlineSize: 640 }],
              contentBoxSize: [{ blockSize: 320, inlineSize: 640 }],
              devicePixelContentBoxSize: [{ blockSize: 320, inlineSize: 640 }]
            }
          ],
          this
        );
      }

      disconnect() {}

      unobserve() {}
    }
  );
};

const largeImplementationComparisonResult = (
  count: number
): ImplementationComparisonResult => ({
  sourceId: "ui-source",
  differences: Array.from({ length: count }, (_, index) => ({
    id: `diff-${index}`,
    kind: index % 2 === 0 ? "token-mismatch" : "variant-mismatch",
    severity: "review",
    designNodeId: `node-${index}`,
    implementationNodeId: `implementation-${index}`,
    path: `Component ${index % 45}.tokens.fills`,
    designValue: `Token/${index}`,
    implementationValue: `Legacy/${index}`,
    message: `Component ${index % 45} token ${index} needs review.`
  }))
});

const largeComponentWorkbenchReadModel = (count: number): ComponentWorkbenchReadModel => ({
  workbench: {
    suggestions: Array.from({ length: count }, (_, index) => ({
      figmaComponentName: `Figma Component ${index}`,
      suggestedTargetComponentName: `Component${index}`,
      confidence: 0.8,
      reason: "Name and props are similar.",
      manualOverride: false
    })),
    diagnostics: []
  },
  playground: Array.from({ length: count }, (_, index) => ({
    figmaComponentName: `Figma Component ${index}`,
    targetComponentName: `Component${index}`,
    variants: [{ name: "Variant", value: "Primary" }],
    states: [{ name: "Disabled", value: false }],
    implementationProps: { label: `Component ${index}` },
    generatedExample: `<Component${index} />`,
    storybookLinks: [
      {
        storyId: `component-${index}--primary`,
        storyUrl: `https://storybook.example.test/?path=/story/component-${index}`
      }
    ]
  })),
  responsivePackage: {
    packageName: "Checkout responsive handoff",
    frames: Array.from({ length: count }, (_, index) => ({
      breakpoint: index % 3 === 0 ? "desktop" : index % 3 === 1 ? "tablet" : "mobile",
      nodeId: `frame-${index}`,
      frameName: `Frame ${index}`
    })),
    missingBreakpoints: ["wide"]
  },
  versionComparison: {
    handoffId: "handoff-42",
    changed: true,
    summary: "Token and layout changes need review.",
    groups: [
      {
        kind: "token",
        changes: Array.from({ length: count }, (_, index) => ({
          path: `Component${index}.fills`,
          before: `Legacy/${index}`,
          after: `Token/${index}`
        }))
      }
    ]
  }
});

const implementationWorkbenchBridge = (
  workbench: ComponentWorkbenchReadModel
): PluginBridgeClient => ({
  send: vi.fn(async <TResponse,>(message: { readonly type: string }) => {
    if (message.type === "implementationIntake.getComponentWorkbench") {
      return workbench as TResponse;
    }

    return largeImplementationComparisonResult(180) as TResponse;
  }) as unknown as PluginBridgeClient["send"],
  publish: vi.fn()
});

const emptyBridge = (): PluginBridgeClient => ({
  send: vi.fn(async <TResponse,>() => undefined as TResponse) as unknown as PluginBridgeClient["send"],
  publish: vi.fn()
});
