import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { CodeGenerationPanel } from "@modules/code-generation";
import type { HandoffPreparationReadModel } from "@modules/code-generation/PublicAPI/contracts";
import { createDefaultSettings } from "@modules/settings-management";

const renderCodeGenerationPanel = (bridge: PluginBridgeClient) =>
  render(
    <QueryClientProvider client={createFigOpsQueryClient()}>
      <CodeGenerationPanel bridge={bridge} />
    </QueryClientProvider>
  );

describe("codegen progressive disclosure", () => {
  it("keeps the analyzed handoff view summary-first with detailed delivery content collapsed", async () => {
    renderCodeGenerationPanel(createHandoffBridge());

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));

    const handoff = await screen.findByRole("region", { name: "Handoff preparation" });
    expect(within(handoff).getByText("Handoff summary")).toBeInTheDocument();
    expect(within(handoff).getByText("82% ready")).toBeInTheDocument();
    expect(within(handoff).getByText("2 readiness gaps")).toBeInTheDocument();
    expect(within(handoff).getByText("4 token references")).toBeInTheDocument();
    expect(within(handoff).getByText("1 mismatch")).toBeInTheDocument();
    expect(within(handoff).getByText("2 package files")).toBeInTheDocument();
    expect(within(handoff).getByRole("button", { name: "Copy snippet" }))
      .toBeInTheDocument();
    expect(within(handoff).queryByRole("button", { name: "Save local preview" }))
      .not.toBeInTheDocument();
    expect(within(handoff).getByText("Local preview autosaves on this device. Team history needs backend deployment."))
      .toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Analyze selection" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();

    expect(within(handoff).getByText("Token details")).toBeInTheDocument();
    expect(within(handoff).getByText("Component contracts")).toBeInTheDocument();
    expect(within(handoff).getByText("Documentation")).toBeInTheDocument();
    expect(within(handoff).getByText("Handoff Package")).toBeInTheDocument();
    expect(within(handoff).getByText("Advanced delivery details")).toBeInTheDocument();

    expect(within(handoff).queryByText("Primary Button fills color.action.primary"))
      .not.toBeInTheDocument();
    expect(within(handoff).queryByText("No tablet breakpoint frame is linked."))
      .not.toBeInTheDocument();
    expect(within(handoff).queryByText("color: 2 tokens across 1 nodes"))
      .not.toBeInTheDocument();
    expect(within(handoff).queryByText(/color\.action\.primary missing dark/))
      .not.toBeInTheDocument();
    expect(within(handoff).queryByText("legacy.primary -> semantic.primary"))
      .not.toBeInTheDocument();
    expect(within(handoff).queryByText("Primary Button -> Button"))
      .not.toBeInTheDocument();
    expect(within(handoff).queryByText("Checkout token handoff"))
      .not.toBeInTheDocument();
    expect(within(handoff).queryByRole("button", { name: "Copy release docs" }))
      .not.toBeInTheDocument();
    expect(within(handoff).queryByText("handoff/selection.tokens.json"))
      .not.toBeInTheDocument();
    expect(within(handoff).queryByText("Generation profile")).not.toBeInTheDocument();
    expect(within(handoff).queryByText(/Delivery token file/)).not.toBeInTheDocument();
  });

  it("reveals handoff details on demand and preserves copy actions", async () => {
    const clipboard = {
      writeText: vi.fn(async () => undefined)
    };
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: clipboard
    });
    renderCodeGenerationPanel(createHandoffBridge());

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));

    const handoff = await screen.findByRole("region", { name: "Handoff preparation" });
    fireEvent.click(within(handoff).getByRole("button", { name: "Copy snippet" }));
    await waitFor(() => expect(clipboard.writeText).toHaveBeenCalledWith("<Button />"));

    const tokenDetails = within(handoff).getByTestId("handoff-token-details");
    fireEvent.click(within(tokenDetails).getByText("Token details"));
    expect(within(tokenDetails).getByText("Primary Button fills color.action.primary"))
      .toBeInTheDocument();
    expect(within(tokenDetails).getByText("No tablet breakpoint frame is linked."))
      .toBeInTheDocument();
    expect(within(tokenDetails).getByText("color: 2 tokens across 1 nodes"))
      .toBeInTheDocument();
    expect(within(tokenDetails).getByText(/color\.action\.primary missing dark/))
      .toBeInTheDocument();
    expect(within(tokenDetails).getByText("legacy.primary -> semantic.primary"))
      .toBeInTheDocument();

    const contracts = within(handoff).getByTestId("handoff-component-contracts");
    fireEvent.click(within(contracts).getByText("Component contracts"));
    expect(within(contracts).getByText("Primary Button -> Button")).toBeInTheDocument();

    const documentation = within(handoff).getByTestId("handoff-documentation");
    fireEvent.click(within(documentation).getByText("Documentation"));
    expect(within(documentation).getByText("Checkout token handoff")).toBeInTheDocument();
    fireEvent.click(within(documentation).getByRole("button", { name: "Copy release docs" }));
    await waitFor(() =>
      expect(clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining("# Checkout design system release")
      )
    );

    const handoffPackage = within(handoff).getByTestId("handoff-package-details");
    fireEvent.click(within(handoffPackage).getByText("Handoff Package"));
    expect(within(handoffPackage).getByText("handoff/selection.tokens.json"))
      .toBeInTheDocument();
    expect(within(handoffPackage).queryByText(/Outbox|queued write/i)).not.toBeInTheDocument();
    expect(within(handoffPackage).getByText("Pending Sync draft publish-snippet-review"))
      .toBeInTheDocument();

    const delivery = within(handoff).getByTestId("handoff-advanced-details");
    fireEvent.click(within(delivery).getByText("Advanced delivery details"));
    expect(within(delivery).getByText("Generation profile")).toBeInTheDocument();
    expect(within(delivery).getByText("Delivery token file: tokens/source-to-release.json"))
      .toBeInTheDocument();
  });

  it("autosaves the analyzed handoff package to local preview without claiming team sync", async () => {
    const bridge = createHandoffBridge();
    renderCodeGenerationPanel(bridge);

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));

    const feedback = await screen.findByRole("status", { name: "Code generation feedback" });
    await waitFor(() => expect(feedback).toHaveTextContent("Local preview saved on this device."));
    expect(feedback).not.toHaveTextContent(/team|shared|deployed/i);
    await waitFor(() =>
      expect(bridge.send).toHaveBeenCalledWith(
        expect.objectContaining({
          artifactText: expect.stringContaining("Ready to share with engineering."),
          fileName: "handoff-preview.md",
          payloadSummary: "Handoff package 82% ready with 2 package files.",
          targetProvider: "github",
          type: "codegen.saveLocalPreviewHandoffPackage"
        })
      )
    );
  });

  it("generates a snippet and autosaves the latest local preview draft", async () => {
    const bridge = createCodegenActionBridge({
      generate: async () => ({
        title: "Generated button",
        language: "RAZOR",
        framework: "plainRazor",
        code: "<Button />",
        fileExtension: ".razor",
        imports: [],
        sourceNodeIds: ["button"]
      })
    });
    renderCodeGenerationPanel(bridge);

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    expect(await screen.findByText("<Button />")).toBeInTheDocument();
    await waitFor(() =>
      expect(bridge.send).toHaveBeenCalledWith(
        expect.objectContaining({ type: "codegen.saveLocalPreviewHandoffPackage" })
      )
    );
    expect(screen.getByRole("status", { name: "Code generation feedback" }))
      .toHaveTextContent("Local preview saved on this device.");
  });

  it("keeps the generated snippet when local preview preparation fails", async () => {
    renderCodeGenerationPanel(createCodegenActionBridge({
      analyze: async () => {
        throw new Error("token=secret-handoff-prep");
      },
      generate: async () => ({
        title: "Generated button",
        language: "RAZOR",
        framework: "plainRazor",
        code: "<Button />",
        fileExtension: ".razor",
        imports: [],
        sourceNodeIds: ["button"]
      })
    }));

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    expect(await screen.findByText("<Button />")).toBeInTheDocument();
    const feedback = await screen.findByRole("status", { name: "Code generation feedback" });
    expect(feedback).toHaveTextContent("Snippet generated. Local preview could not be prepared.");
    expect(feedback).not.toHaveTextContent("secret-handoff-prep");
  });

  it("reports unavailable clipboard for snippet copy actions", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined
    });
    renderCodeGenerationPanel(createHandoffBridge());

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));

    const handoff = await screen.findByRole("region", { name: "Handoff preparation" });
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(screen.getByRole("status")).toHaveTextContent("Clipboard unavailable.");

    fireEvent.click(within(handoff).getByRole("button", { name: "Copy snippet" }));
    expect(screen.getByRole("status")).toHaveTextContent("Clipboard unavailable.");
  });

  it("reports rejected clipboard writes for snippet and documentation copy actions", async () => {
    const clipboard = {
      writeText: vi.fn(async () => {
        throw new Error("denied");
      })
    };
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: clipboard
    });
    renderCodeGenerationPanel(createHandoffBridge());

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));

    const handoff = await screen.findByRole("region", { name: "Handoff preparation" });
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Clipboard write failed."));

    const documentation = within(handoff).getByTestId("handoff-documentation");
    fireEvent.click(within(documentation).getByText("Documentation"));
    fireEvent.click(within(documentation).getByRole("button", { name: "Copy release docs" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Clipboard write failed."));
  });

  it("announces generation success and codegen failures through named semantic feedback", async () => {
    const successBridge = createCodegenActionBridge({
      generate: async () => ({
        title: "Generated button",
        language: "RAZOR",
        framework: "plainRazor",
        code: "<Button />",
        fileExtension: ".razor",
        imports: [],
        sourceNodeIds: ["button"]
      })
    });
    const view = renderCodeGenerationPanel(successBridge);

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    expect(
      await screen.findByRole("status", { name: "Code generation feedback" })
    ).toHaveTextContent("Local preview saved on this device.");
    expect(screen.getByText("<Button />")).toBeInTheDocument();
    view.unmount();

    renderCodeGenerationPanel(createCodegenActionBridge({
      analyze: async () => {
        throw new Error("token=secret-provider-error");
      },
      generate: async () => {
        throw new Error("token=secret-provider-error");
      }
    }));

    await waitFor(() => expect(screen.getByLabelText("Framework")).toHaveValue("plainRazor"));
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    const generateFailure = await screen.findByRole("alert", {
      name: "Code generation feedback"
    });
    expect(generateFailure).toHaveTextContent(
      "Snippet could not be generated. Check the selected frame and framework settings."
    );
    expect(generateFailure).not.toHaveTextContent("secret-provider-error");

    fireEvent.click(screen.getByRole("button", { name: "Analyze selection" }));

    const analyzeFailure = await screen.findByRole("alert", {
      name: "Code generation feedback"
    });
    expect(analyzeFailure).toHaveTextContent(
      "Selection could not be analyzed. Check the selected frame and component map."
    );
    expect(analyzeFailure).not.toHaveTextContent("secret-provider-error");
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

    if (message.type === "codegen.saveLocalPreviewHandoffPackage") {
      expect(message).toMatchObject({
        artifactText: expect.stringContaining("Ready to share with engineering."),
        fileName: "handoff-preview.md",
        payloadSummary: "Handoff package 82% ready with 2 package files.",
        targetProvider: "github"
      });
      return {
        detail: "Local preview backend stored this handoff on this device only.",
        jobId: "job_preview",
        statusLabel: "Saved locally",
        usageEventId: "usage_preview"
      } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});

const createCodegenActionBridge = ({
  analyze,
  generate
}: {
  readonly analyze?: () => Promise<unknown>;
  readonly generate?: () => Promise<unknown>;
}): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "settings.getActiveSettings") {
      return {
        ...createDefaultSettings(),
        defaultFramework: "plainRazor"
      } as TResponse;
    }

    if (message.type === "codegen.setFramework") {
      return true as TResponse;
    }

    if (message.type === "codegen.generateSnippet") {
      return (generate ? await generate() : {}) as TResponse;
    }

    if (message.type === "codegen.getHandoffPreparation") {
      return (analyze ? await analyze() : handoffPreparationReadModel()) as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});

const handoffPreparationReadModel = (): HandoffPreparationReadModel => ({
  tokenInspection: {
    selectedNodeIds: ["button"],
    summary: {
      totalReferences: 4,
      missingTokenWarnings: 1,
      implementationMismatches: 1
    },
    references: [
      {
        nodeId: "button",
        nodeName: "Primary Button",
        property: "fills",
        tokenName: "color.action.primary",
        fallbackValue: "#0033ff",
        depth: 0,
        implementationStatus: "mismatch"
      }
    ]
  },
  readiness: {
    score: 82,
    coverage: {
      breakpoints: ["desktop"],
      mappedComponents: 1,
      totalComponents: 2,
      taggedInteractiveNodes: 1,
      tokenizedNodes: 1,
      totalTokenWarnings: 1
    },
    gaps: [
      { kind: "breakpoint", message: "No tablet breakpoint frame is linked." },
      { kind: "component-map", message: "Secondary button needs a component map." }
    ]
  },
  componentContracts: [
    {
      figmaComponentName: "Primary Button",
      targetComponentName: "Button",
      framework: "plainRazor",
      imports: [],
      props: { variant: "Primary" },
      variants: [{ name: "Variant", value: "Primary" }],
      snippets: [{ language: "tsx", code: "<Button />" }],
      sourceEvidence: ["button"]
    }
  ],
  generationProfile: {
    id: "razor",
    framework: "plainRazor",
    importStyle: "named",
    accessibility: ["Generated snippets preserve labels."],
    tokenNaming: "dot"
  },
  snippet: {
    title: "Primary Button",
    language: "RAZOR",
    framework: "plainRazor",
    code: "<Button />",
    fileExtension: ".razor",
    imports: [],
    sourceNodeIds: ["button"]
  },
  publishReview: {
    summary: "Ready to share with engineering.",
    diff: [],
    rawPayload: {},
    providerTarget: {
      provider: "github",
      destination: "acme/web",
      branch: "handoff/button",
      pullRequestId: "42"
    },
    commitNote: "figops(snippet): review button handoff",
    outboxDraft: { operation: "publish-snippet-review", payload: {} }
  },
  artifactBundle: {
    id: "bundle",
    files: [
      { kind: "snippet", path: "handoff/button.razor", content: "<Button />" },
      {
        kind: "tokens",
        path: "handoff/selection.tokens.json",
        content: '{"color.action.primary":"#0033ff"}'
      }
    ]
  },
  deliveryProfile: {
    id: "tokens",
    tokenFile: "tokens/source-to-release.json",
    styleDictionary: {
      transforms: ["attribute/cti", "name/cti/kebab"],
      platforms: ["css", "ts"]
    }
  },
  tokenSetSummary: {
    handoffScope: "Current selection",
    sets: [{ name: "color", tokenCount: 2, nodeCount: 1 }]
  },
  themeModeCoverage: {
    requiredModes: ["light", "dark"],
    coveredModes: ["light"],
    missing: [{ tokenName: "color.action.primary", modes: ["dark"] }],
    complete: false
  },
  tokenRemapIntents: [
    {
      id: "remap-primary",
      nodeId: "button",
      property: "fills",
      fromToken: "legacy.primary",
      toToken: "semantic.primary",
      reason: "Align with maintained semantic tokens.",
      approved: false,
      destructiveCanvasRewrite: false
    }
  ],
  livingTokenDocumentation: {
    title: "Checkout token handoff",
    markdown: "# Checkout token handoff\n\nPrimary Button fills documentation row."
  },
  designSystemReleaseDocumentation: {
    title: "Checkout design system release",
    markdown: "# Checkout design system release\n\nPrimary Button ready for release."
  }
});
