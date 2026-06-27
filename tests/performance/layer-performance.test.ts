import { describe, expect, it, vi } from "vitest";
import { createSelectionSnapshotFromNodes } from "@core/figma/createSelectionSnapshot";
import { extractDesignTokensFromSnapshot } from "@core/figma/DesignTokens";
import type { SelectionNodeSnapshot, SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import { StorageBackedCacheProvider } from "@core/cache/StorageBackedCacheProvider";
import type { FetchLike } from "@core/http/FetchLike";
import { handlePluginBridgeMessage } from "@core/plugin-bridge/handlePluginBridgeMessage";
import { Mediator } from "@core/messaging/Mediator";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import { NamespacedStorageProvider } from "@core/storage/NamespacedStorageProvider";
import {
  buildDesignAst,
  DefaultCompilerFactory,
  GenerateSnippetHandler,
  GenerateSnippetQuery
} from "@modules/code-generation";
import {
  FigmaClientStorageProvider,
  createDefaultSettings,
  SettingsMessageTypes
} from "@modules/settings-management";
import {
  AddCommentCommand,
  AzureDevOpsTrackerAdapter,
  CachedTaskTrackerReader,
  FetchTrackedItemQuery,
  InMemoryTaskWriter,
  JiraCloudTrackerAdapter,
  LinkSelectionToTaskHandler,
  MockSourceControlReader,
  PushDesignSpecCommand,
  PushDesignSpecHandler,
  StaticTaskProviderRegistry,
  createDefaultCapabilities,
  type ITaskTrackerReader
} from "@modules/task-management";
import { sanitizeRichText } from "@modules/task-management/Domain/sanitizeRichText";
import { comparePixelBuffers } from "@modules/visual-qa";
import {
  expectTailLatencyWithinBudget,
  measureTailLatency,
  percentile
} from "./latencyBudget";

const adoConnection = () => ({
  provider: "azure-devops" as const,
  organization: "org",
  project: "project",
  pat: "pat"
});

const adoResolver = () => ({
  resolve: vi.fn(async () => adoConnection()),
  resolveSourceControl: vi.fn(async () => adoConnection())
});

describe("tail-latency performance budgets", () => {
  it("calculates p95 and p99 with nearest-rank percentiles", () => {
    const samples = Array.from({ length: 100 }, (_, index) => index + 1);

    expect(percentile(samples, 95)).toBe(95);
    expect(percentile(samples, 99)).toBe(99);
  });

  it("keeps Domain visual diff work within p95 and p99 budgets", async () => {
    const baseline = pixelBuffer(96, 96);
    const candidate = pixelBuffer(96, 96, 11);

    const metrics = await measureTailLatency(
      () => {
        comparePixelBuffers(baseline, candidate, {
          pixelThreshold: 0.05,
          allowedDifferencePercent: 10
        });
      },
      { samples: 45, warmup: 8 }
    );

    expect(metrics.sampleCount).toBe(45);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 9, p95Ms: 12, p99Ms: 25 });
  });

  it("keeps Domain rich-text sanitization within p95 and p99 budgets", async () => {
    const unsafeHtml = Array.from(
      { length: 250 },
      (_, index) =>
        `<p onclick="alert(${index})"><a href="javascript:alert(${index})">Item ${index}</a></p><script>bad()</script>`
    ).join("");
    let sanitized = "";

    const metrics = await measureTailLatency(
      () => {
        sanitized = sanitizeRichText(unsafeHtml);
      },
      { samples: 40, warmup: 6 }
    );

    expect(sanitized).not.toContain("<script>");
    expect(sanitized).not.toContain("javascript:");
    expect(metrics.sampleCount).toBe(40);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 9, p95Ms: 12, p99Ms: 25 });
  });

  it("keeps Domain Figma snapshot and token extraction within p95 and p99 budgets", async () => {
    const nodes = fakeSceneNodes(80);
    let snapshot: SelectionSnapshot | undefined;
    let tokenCount = 0;

    const metrics = await measureTailLatency(
      () => {
        snapshot = createSelectionSnapshotFromNodes(nodes, {
          resolveVariableName: (id) => `Token/${id}`
        });
        tokenCount = Object.keys(extractDesignTokensFromSnapshot(snapshot)).length;
      },
      { samples: 35, warmup: 6 }
    );

    expect(snapshot?.selectedNodeIds).toHaveLength(80);
    expect(tokenCount).toBeGreaterThan(150);
    expect(metrics.sampleCount).toBe(35);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 19, p95Ms: 25, p99Ms: 50 });
  });

  it("keeps codegen component mapping within p95 and p99 budgets", async () => {
    const compiler = new DefaultCompilerFactory().getCompiler("reactJsx");
    const componentMap = {
      entries: Array.from({ length: 300 }, (_, index) => ({
        figmaComponentName: `Mapped Component ${index}`,
        targetComponentName: `Generated${index}`,
        framework: "reactJsx" as const,
        defaultProps: { index }
      }))
    };
    const snapshot: SelectionSnapshot = {
      selectedNodeIds: ["mapped"],
      nodes: [
        {
          id: "mapped",
          name: "Mapped Component 299",
          type: "INSTANCE",
          componentName: "Mapped Component 299"
        }
      ]
    };
    let code = "";

    const metrics = await measureTailLatency(
      () => {
        code = compiler.compile({ framework: "reactJsx", snapshot, componentMap }).code;
      },
      { samples: 40, warmup: 6 }
    );

    expect(code).toBe("<Generated299 index={299} />");
    expect(metrics.sampleCount).toBe(40);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 8, p95Ms: 10, p99Ms: 20 });
  });

  it("keeps Domain DesignAst construction within p95 and p99 budgets", async () => {
    const snapshot = astSnapshot(160);
    const componentMap = {
      entries: Array.from({ length: 40 }, (_, index) => ({
        figmaComponentName: `Mapped Component ${index}`,
        targetComponentName: `Generated${index}`,
        framework: "reactJsx" as const,
        defaultProps: { index }
      }))
    };
    let rootCount = 0;
    let warningCount = 0;

    const metrics = await measureTailLatency(
      () => {
        const ast = buildDesignAst(snapshot, componentMap);
        rootCount = ast.roots.length;
        warningCount = ast.warnings.length;
      },
      { samples: 35, warmup: 6 }
    );

    expect(rootCount).toBe(1);
    expect(warningCount).toBe(60);
    expect(metrics.sampleCount).toBe(35);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 19, p95Ms: 25, p99Ms: 50 });
  });

  it("keeps Application codegen orchestration within p95 and p99 budgets", async () => {
    const snapshot = largeSnapshot(120);
    const mediator = new Mediator();
    mediator.registerRequest(SettingsMessageTypes.getActiveSettings, async () => ({
      ...createDefaultSettings(),
      defaultFramework: "mudBlazor"
    }));
    const handler = new GenerateSnippetHandler(
      mediator,
      { getCurrentSelection: async () => snapshot },
      { getComponentMap: async () => ({ entries: [] }) },
      new DefaultCompilerFactory()
    );

    const metrics = await measureTailLatency(
      async () => {
        await handler.handle(new GenerateSnippetQuery("mudBlazor", snapshot));
      },
      { samples: 35, warmup: 6 }
    );

    expect(metrics.sampleCount).toBe(35);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 15, p95Ms: 20, p99Ms: 40 });
  });

  it("keeps Application link orchestration bounded to one provider read per operation", async () => {
    const samples = 30;
    const warmup = 5;
    const reader: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(async (request) => ({
        provider: request.connection.provider,
        id: request.itemId,
        key: request.itemId,
        title: "Checkout",
        state: "Active",
        comments: [],
        pullRequests: [],
        commits: [],
        branches: [],
        links: [],
        capabilities: createDefaultCapabilities()
      })),
      getSprintCoverage: vi.fn()
    };
    const writer = new InMemoryTaskWriter();
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": { reader, writer, sourceControl: new MockSourceControlReader() },
      "azure-devops-server": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-cloud": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-data-center": { reader, writer, sourceControl: new MockSourceControlReader() }
    });
    const fetchHandler = new (await import("@modules/task-management")).FetchTrackedItemHandler(
      adoResolver(),
      registry
    );
    const selectionProvider = {
      getCurrentSelection: vi.fn(async () => largeSnapshot(2))
    };
    const canvasLinks = {
      linkSelection: vi.fn(async () => undefined),
      getLinkedTask: vi.fn(async () => null),
      syncStatus: vi.fn(async () => undefined)
    };
    const handler = new LinkSelectionToTaskHandler(fetchHandler, selectionProvider, canvasLinks);

    const metrics = await measureTailLatency(
      async () => {
        await handler.handle({ type: "task.linkSelectionToTask", itemId: "42" });
      },
      { samples, warmup }
    );

    const totalOperations = samples + warmup;
    expect(reader.fetchTrackedItem).toHaveBeenCalledTimes(totalOperations);
    expect(selectionProvider.getCurrentSelection).toHaveBeenCalledTimes(totalOperations);
    expect(canvasLinks.linkSelection).toHaveBeenCalledTimes(totalOperations);
    expect(metrics.sampleCount).toBe(samples);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 12, p95Ms: 15, p99Ms: 45 });
  });

  it("keeps Application design-spec orchestration bounded to one selection, version, and write", async () => {
    const samples = 25;
    const warmup = 5;
    const writer = new InMemoryTaskWriter();
    const reader: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(),
      getSprintCoverage: vi.fn()
    };
    const registry = new StaticTaskProviderRegistry({
      "azure-devops": { reader, writer, sourceControl: new MockSourceControlReader() },
      "azure-devops-server": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-cloud": { reader, writer, sourceControl: new MockSourceControlReader() },
      "jira-data-center": { reader, writer, sourceControl: new MockSourceControlReader() }
    });
    const selectionProvider = {
      getCurrentSelection: vi.fn(async () => tokenSnapshot(12))
    };
    const versionHistory = {
      saveVersionSnapshot: vi.fn(async () => ({ id: "version-1" }))
    };
    const handler = new PushDesignSpecHandler(
      adoResolver(),
      registry,
      selectionProvider,
      versionHistory
    );

    const metrics = await measureTailLatency(
      async () => {
        await handler.handle(new PushDesignSpecCommand("42", "Spec body"));
      },
      { samples, warmup }
    );

    const totalOperations = samples + warmup;
    expect(selectionProvider.getCurrentSelection).toHaveBeenCalledTimes(totalOperations);
    expect(versionHistory.saveVersionSnapshot).toHaveBeenCalledTimes(totalOperations);
    expect(writer.writes).toHaveLength(totalOperations);
    expect(metrics.sampleCount).toBe(samples);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 12, p95Ms: 15, p99Ms: 30 });
  });

  it("keeps Infrastructure cache hits within p95 and p99 budgets and avoids upstream reads", async () => {
    const upstream: ITaskTrackerReader = {
      fetchTrackedItem: vi.fn(async (request) => ({
        provider: request.connection.provider,
        id: request.itemId,
        key: request.itemId,
        title: "Checkout",
        state: "Active",
        comments: [],
        pullRequests: [],
        commits: [],
        branches: [],
        links: [],
        capabilities: createDefaultCapabilities()
      })),
      getSprintCoverage: vi.fn(async (request) => ({
        provider: request.connection.provider,
        sprintName: request.sprintName,
        totalItems: 1,
        linkedItems: 1,
        unlinkedItems: 0,
        coveragePercent: 100
      }))
    };
    const reader = new CachedTaskTrackerReader(
      upstream,
      new StorageBackedCacheProvider(new InMemoryStorageProvider(), () => 1_000),
      { trackedItemTtlSeconds: 60, sprintCoverageTtlSeconds: 30 }
    );
    const request = {
      itemId: "42",
      connection: {
        provider: "azure-devops" as const,
        organization: "org",
        project: "project",
        pat: "pat"
      }
    };

    await reader.fetchTrackedItem(request);
    vi.mocked(upstream.fetchTrackedItem).mockClear();

    const metrics = await measureTailLatency(
      async () => {
        await reader.fetchTrackedItem(request);
      },
      { samples: 45, warmup: 8 }
    );

    expect(upstream.fetchTrackedItem).not.toHaveBeenCalled();
    expectTailLatencyWithinBudget(metrics, { p50Ms: 8, p95Ms: 10, p99Ms: 25 });
  });

  it("keeps Infrastructure TTL boundary checks within p95 and p99 budgets", async () => {
    const storage = new InMemoryStorageProvider();
    let now = 1_000;
    const cache = new StorageBackedCacheProvider(storage, () => now);

    const metrics = await measureTailLatency(
      async () => {
        await cache.set("boundary", { value: "fresh" }, 1);
        now = 1_999;
        expect(await cache.get("boundary")).toEqual({ value: "fresh" });
        now = 2_000;
        expect(await cache.get("boundary")).toBeNull();
        now = 1_000;
      },
      { samples: 25, warmup: 5 }
    );

    expect(metrics.sampleCount).toBe(25);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 9, p95Ms: 12, p99Ms: 25 });
  });

  it("keeps ADO fetch shaping within p95 and p99 budgets", async () => {
    const samples = 25;
    const warmup = 5;
    const fetcher = vi.fn<FetchLike>(async (input) => successfulResponse(adoResponseFor(input)));
    const adapter = new AzureDevOpsTrackerAdapter(fetcher);

    const metrics = await measureTailLatency(
      async () => {
        await adapter.fetchTrackedItem({
          itemId: "42",
          connection: {
            provider: "azure-devops",
            organization: "org",
            project: "project",
            pat: "pat"
          }
        });
      },
      { samples, warmup }
    );

    expect(fetcher).toHaveBeenCalledTimes((samples + warmup) * 2);
    expect(String(fetcher.mock.calls[0][0])).toContain("_apis/wit/workitems/42");
    expect(String(fetcher.mock.calls[1][0])).toContain("_apis/wit/workItems/42/comments");
    expect(metrics.sampleCount).toBe(samples);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 15, p95Ms: 20, p99Ms: 40 });
  });

  it("keeps Jira paginated sprint coverage within p95 and p99 budgets", async () => {
    const samples = 20;
    const warmup = 4;
    const fetcher = vi.fn<FetchLike>(async (input) => successfulResponse(jiraSearchPageFor(input)));
    const adapter = new JiraCloudTrackerAdapter(fetcher);

    const metrics = await measureTailLatency(
      async () => {
        const coverage = await adapter.getSprintCoverage({
          sprintName: "Sprint 12",
          linkedItemIds: ["J-1", "J-199"],
          connection: {
            provider: "jira-cloud",
            siteUrl: "https://figops.atlassian.net",
            email: "designer@example.com",
            apiToken: "token"
          }
        });
        expect(coverage).toMatchObject({
          totalItems: 205,
          linkedItems: 2,
          unlinkedItems: 203
        });
      },
      { samples, warmup }
    );

    expect(fetcher).toHaveBeenCalledTimes((samples + warmup) * 3);
    expect(String(fetcher.mock.calls[0][0])).toContain("startAt=0&maxResults=100");
    expect(String(fetcher.mock.calls[1][0])).toContain("startAt=100&maxResults=100");
    expect(String(fetcher.mock.calls[2][0])).toContain("startAt=200&maxResults=100");
    expect(metrics.sampleCount).toBe(samples);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 19, p95Ms: 25, p99Ms: 50 });
  });

  it("keeps Figma clientStorage serialization within p95 and p99 budgets", async () => {
    const stored = new Map<string, unknown>();
    vi.stubGlobal("figma", {
      clientStorage: {
        getAsync: vi.fn(async (key: string) => jsonClone(stored.get(key))),
        setAsync: vi.fn(async (key: string, value: unknown) => {
          stored.set(key, jsonClone(value));
        }),
        deleteAsync: vi.fn(async (key: string) => {
          stored.delete(key);
        })
      }
    });
    const storage = new FigmaClientStorageProvider();
    const value = {
      entries: Array.from({ length: 120 }, (_, index) => ({
        figmaComponentName: `Component ${index}`,
        targetComponentName: `Target${index}`,
        defaultProps: { index, enabled: index % 2 === 0 }
      }))
    };

    const metrics = await measureTailLatency(
      async () => {
        await storage.set("component-map", value);
        expect(await storage.get("component-map")).toEqual(value);
        await storage.delete("component-map");
      },
      { samples: 25, warmup: 5 }
    );

    expect(figma.clientStorage.setAsync).toHaveBeenCalled();
    expect(metrics.sampleCount).toBe(25);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 15, p95Ms: 20, p99Ms: 40 });
    vi.unstubAllGlobals();
  });

  it("keeps PublicAPI command/query serialization within p95 and p99 budgets", async () => {
    const messages = Array.from({ length: 150 }, (_, index) => [
      new FetchTrackedItemQuery(`US-${index}`, "azure-devops"),
      new AddCommentCommand(`US-${index}`, `Visual mismatch ${index}`, "azure-devops"),
      new GenerateSnippetQuery("plainRazor", largeSnapshot(4))
    ]).flat();

    const metrics = await measureTailLatency(
      () => {
        JSON.stringify(messages);
      },
      { samples: 45, warmup: 8 }
    );

    expect(metrics.sampleCount).toBe(45);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 9, p95Ms: 12, p99Ms: 25 });
  });

  it("keeps Core mediator dispatch within p95 and p99 budgets", async () => {
    const mediator = new Mediator();
    mediator.registerRequest("perf.echo", async (message) => ({
      echoed: (message as unknown as { readonly payload: number }).payload
    }));
    let latest = 0;

    const metrics = await measureTailLatency(
      async () => {
        const result = await mediator.send<{ readonly echoed: number }>({
          type: "perf.echo",
          payload: latest
        } as any);
        latest = result.echoed + 1;
      },
      { samples: 45, warmup: 8 }
    );

    expect(latest).toBe(53);
    expect(metrics.sampleCount).toBe(45);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 6, p95Ms: 8, p99Ms: 16 });
  });

  it("keeps Core plugin bridge message handling within p95 and p99 budgets", async () => {
    const mediator = new Mediator();
    const responses: unknown[] = [];
    mediator.registerRequest(
      "bridge.echo",
      async (message) => (message as unknown as { readonly text: string }).text
    );

    const metrics = await measureTailLatency(
      async () => {
        await handlePluginBridgeMessage(
          mediator,
          {
            id: String(responses.length),
            kind: "figops-request",
            dispatch: "send",
            message: { type: "bridge.echo", text: "ok" } as any
          },
          (message) => responses.push(message)
        );
      },
      { samples: 45, warmup: 8 }
    );

    expect(responses).toHaveLength(53);
    expect(responses.at(-1)).toMatchObject({ ok: true, value: "ok" });
    expect(metrics.sampleCount).toBe(45);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 8, p95Ms: 10, p99Ms: 20 });
  });

  it("keeps Core namespaced storage/cache wrappers within p95 and p99 budgets", async () => {
    const storage = new NamespacedStorageProvider(new InMemoryStorageProvider(), "figops.perf");
    const cache = new StorageBackedCacheProvider(storage, () => 1_000);

    const metrics = await measureTailLatency(
      async () => {
        await cache.set("settings", { activeProvider: "azure-devops", value: 42 }, 60);
        expect(await cache.get("settings")).toEqual({
          activeProvider: "azure-devops",
          value: 42
        });
      },
      { samples: 40, warmup: 6 }
    );

    expect(metrics.sampleCount).toBe(40);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 8, p95Ms: 10, p99Ms: 20 });
  });
});

const pixelBuffer = (width: number, height: number, mutationEvery = 0) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    const mutated = mutationEvery > 0 && index % mutationEvery === 0;
    data[offset] = mutated ? 120 : 16;
    data[offset + 1] = 64;
    data[offset + 2] = mutated ? 240 : 128;
    data[offset + 3] = 255;
  }

  return { width, height, data };
};

const largeSnapshot = (childCount: number): SelectionSnapshot => ({
  selectedNodeIds: ["root"],
  nodes: [
    {
      id: "root",
      name: "Vertical Stack / Checkout",
      type: "FRAME",
      children: Array.from({ length: childCount }, (_, index): SelectionNodeSnapshot => ({
        id: `child-${index}`,
        name: index % 3 === 0 ? "Primary Button" : `Checkout Label ${index}`,
        type: index % 3 === 0 ? "FRAME" : "TEXT",
        text: index % 3 === 0 ? undefined : `Field ${index}`
      }))
    }
  ]
});

const tokenSnapshot = (childCount: number): SelectionSnapshot => ({
  selectedNodeIds: ["root"],
  nodes: [
    {
      id: "root",
      name: "Token Frame",
      type: "FRAME",
      boundVariables: { fills: "Color/Primary" },
      fills: [{ type: "SOLID", color: { r: 0.1, g: 0.2, b: 0.3 } }],
      children: Array.from({ length: childCount }, (_, index): SelectionNodeSnapshot => ({
        id: `token-${index}`,
        name: `Token Child ${index}`,
        type: "RECTANGLE",
        boundVariables: { fills: [`Color/${index}`, `Spacing/${index}`] },
        fills: [{ type: "SOLID", color: { r: 0.2, g: 0.3, b: 0.4 } }]
      }))
    }
  ]
});

const astSnapshot = (childCount: number): SelectionSnapshot => ({
  selectedNodeIds: ["root"],
  nodes: [
    {
      id: "root",
      name: "Checkout Actions",
      type: "FRAME",
      layoutMode: "HORIZONTAL",
      itemSpacing: 12,
      paddingTop: 8,
      paddingRight: 16,
      paddingBottom: 8,
      paddingLeft: 16,
      boundVariables: { itemSpacing: "Space/300", fills: "Color/Surface" },
      fills: [{ type: "SOLID", color: { r: 0.98, g: 0.98, b: 0.96 } }],
      children: Array.from({ length: childCount }, (_, index): SelectionNodeSnapshot => ({
        id: `ast-${index}`,
        name: `Mapped Component ${index}`,
        type: index % 2 === 0 ? "INSTANCE" : "TEXT",
        componentName: index % 2 === 0 ? `Mapped Component ${index}` : undefined,
        text: index % 2 === 0 ? undefined : `Label ${index}`,
        boundVariables: { fills: `Color/${index}` },
        fills: [{ type: "SOLID", color: { r: 0.2, g: 0.3, b: 0.4 } }]
      }))
    }
  ]
});

const fakeSceneNodes = (count: number): readonly SceneNode[] => {
  return Array.from({ length: count }, (_, index) =>
    ({
      id: `node-${index}`,
      name: `Frame ${index}`,
      type: "FRAME",
      fills: [{ type: "SOLID", color: { r: 0.1, g: 0.2, b: 0.3 }, opacity: 1 }],
      boundVariables: {
        fills: [{ id: `color-${index}` }],
        itemSpacing: { id: `spacing-${index}` }
      },
      children: [
        {
          id: `node-${index}-text`,
          name: `Label ${index}`,
          type: "TEXT",
          characters: `Label ${index}`,
          fills: [{ type: "SOLID", color: { r: 0.4, g: 0.5, b: 0.6 }, opacity: 1 }],
          boundVariables: { fills: { id: `text-color-${index}` } }
        }
      ]
    }) as unknown as SceneNode
  );
};

const successfulResponse = (body: unknown) => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => body
});

const adoResponseFor = (input: Parameters<FetchLike>[0]) => {
  const url = String(input);
  if (url.includes("/comments?")) {
    return { comments: [] };
  }

  return {
    id: 42,
    fields: {
      "System.Title": "Checkout",
      "System.State": "Active",
      "Microsoft.VSTS.Common.AcceptanceCriteria": "<p>Can submit</p>"
    },
    relations: []
  };
};

const jiraSearchPageFor = (input: Parameters<FetchLike>[0]) => {
  const startAt = Number(new URL(String(input)).searchParams.get("startAt") ?? "0");
  const total = 205;
  const size = Math.min(100, total - startAt);
  return {
    total,
    issues: Array.from({ length: size }, (_, index) => {
      const key = `J-${startAt + index}`;
      return { id: key, key, fields: {} };
    })
  };
};

const jsonClone = <TValue>(value: TValue): TValue => JSON.parse(JSON.stringify(value)) as TValue;
