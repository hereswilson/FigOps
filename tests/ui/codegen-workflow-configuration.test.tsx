import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { CodeGenerationPanel } from "@modules/code-generation";
import { createDefaultSettings } from "@modules/settings-management";

const renderCodeGenerationPanel = (bridge: PluginBridgeClient) =>
  render(
    <QueryClientProvider client={createFigOpsQueryClient()}>
      <CodeGenerationPanel bridge={bridge} />
    </QueryClientProvider>
  );

const renderCodeGenerationPanelWithClient = (
  bridge: PluginBridgeClient,
  queryClient: ReturnType<typeof createFigOpsQueryClient>
) =>
  render(
    <QueryClientProvider client={queryClient}>
      <CodeGenerationPanel bridge={bridge} />
    </QueryClientProvider>
  );

describe("codegen workflow configuration", () => {
  it("uses the saved default codegen framework from settings until the user changes it", async () => {
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "settings.getActiveSettings") {
          return {
            ...createDefaultSettings(),
            defaultFramework: "emailHtml"
          } as TResponse;
        }

        if (message.type === "codegen.setFramework") {
          return undefined as TResponse;
        }

        if (message.type === "codegen.generateSnippet") {
          return {
            code: "<table><tr><td>Generated</td></tr></table>",
            extension: ".html",
            framework: message.framework,
            language: "HTML"
          } as TResponse;
        }

        if (message.type === "codegen.getHandoffPreparation") {
          return { ...handoffPreparationReadModel(), snippet: {
            title: "Email", code: "<table><tr><td>Generated</td></tr></table>", fileExtension: ".html", framework: message.framework, language: "HTML", imports: [], sourceNodeIds: ["button"]
          } } as TResponse;
        }

        return {} as TResponse;
      }) as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };
    const send = vi.mocked(bridge.send);

    renderCodeGenerationPanel(bridge);

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("emailHtml"));
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "codegen.generateSnippet",
          framework: "emailHtml"
        })
      )
    );
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "codegen.setFramework",
        framework: "emailHtml"
      })
    );
  });

  it("restores analyzed handoff preparation from cache after navigation", async () => {
    const queryClient = createFigOpsQueryClient();
    const bridge = createHandoffBridge();
    const send = vi.mocked(bridge.send);
    const view = renderCodeGenerationPanelWithClient(bridge, queryClient);

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));
    await screen.findByRole("region", { name: "Handoff preparation" });

    view.unmount();
    renderCodeGenerationPanelWithClient(bridge, queryClient);

    expect(await screen.findByRole("region", { name: "Handoff preparation" })).toBeInTheDocument();
    expect(screen.getByText("<Button />")).toBeInTheDocument();
    expect(
      send.mock.calls.filter(([message]) => message.type === "codegen.getHandoffPreparation")
    ).toHaveLength(1);
  });

  it("clears locally generated snippets when the selected framework changes", async () => {
    const bridge = createHandoffBridge();

    renderCodeGenerationPanel(bridge);

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));
    expect(await screen.findByText("<Button />")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Framework"), {
      target: { value: "reactJsx" }
    });

    expect(screen.queryByText("<Button />")).not.toBeInTheDocument();
    expect(screen.getByText("Select a Figma node and generate a snippet.")).toBeInTheDocument();
  });
});

const createHandoffBridge = (): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "settings.getActiveSettings") {
      return {
        ...createDefaultSettings(),
        defaultFramework: "plainRazor"
      } as TResponse;
    }

    if (message.type === "codegen.getHandoffPreparation") {
      return handoffPreparationReadModel() as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});

const handoffPreparationReadModel = () => ({
  tokenInspection: {
    selectedNodeIds: ["button"],
    summary: {
      totalReferences: 0,
      missingTokenWarnings: 0,
      implementationMismatches: 0
    },
    references: []
  },
  readiness: {
    score: 100,
    coverage: {
      breakpoints: ["desktop"],
      mappedComponents: 1,
      totalComponents: 1,
      taggedInteractiveNodes: 1,
      tokenizedNodes: 1,
      totalTokenWarnings: 0
    },
    gaps: []
  },
  componentContracts: [],
  generationProfile: {
    id: "razor",
    framework: "plainRazor",
    importStyle: "named",
    accessibility: [],
    tokenNaming: "dot"
  },
  snippet: {
    title: "Button",
    language: "RAZOR",
    framework: "plainRazor",
    code: "<Button />",
    fileExtension: ".razor",
    imports: [],
    sourceNodeIds: ["button"]
  },
  publishReview: {
    summary: "Ready.",
    diff: [],
    rawPayload: {},
    providerTarget: { provider: "azure-devops", destination: "123" },
    commitNote: "figops(snippet): review",
    outboxDraft: { operation: "publish-snippet-review", payload: {} }
  },
  artifactBundle: {
    id: "bundle",
    files: []
  },
  deliveryProfile: {
    id: "tokens",
    tokenFile: "tokens.json",
    styleDictionary: {
      transforms: [],
      platforms: []
    }
  },
  tokenSetSummary: {
    handoffScope: "Current selection",
    sets: []
  },
  themeModeCoverage: {
    requiredModes: [],
    coveredModes: [],
    missing: [],
    complete: true
  }
});
