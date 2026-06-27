import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { CodeGenerationPanel } from "@modules/code-generation";
import { ImplementationIntakePanel } from "@modules/implementation-intake";
import type { DesignAst } from "@modules/code-generation/PublicAPI";
import { TaskPanel } from "@modules/task-management";
import { VisualQaPanel } from "@modules/visual-qa";

const renderPanel = (ui: ReactNode) =>
  render(<QueryClientProvider client={createFigOpsQueryClient()}>{ui}</QueryClientProvider>);

const designAst: DesignAst = {
  sourceNodeIds: ["button"],
  warnings: [],
  roots: [
    {
      id: "button",
      kind: "component",
      name: "Primary Button",
      sourceType: "INSTANCE",
      tokens: [{ property: "fills", name: "color.action.primary", fallbackValue: "#0033ff" }],
      children: [],
      component: {
        figmaComponentName: "Primary Button",
        targetComponentName: "Button",
        variants: [{ name: "Variant", value: "Primary" }],
        props: { label: "Pay now" }
      }
    }
  ]
};

describe("competitive feature productization", () => {
  it("lets designers analyze the current selection into token, readiness, contract, publish, and bundle sections", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "codegen.getHandoffPreparation") {
        return {
          tokenInspection: {
            summary: {
              totalReferences: 2,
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
                implementationStatus: "mismatch"
              }
            ]
          },
          readiness: {
            score: 82,
            coverage: {
              breakpoints: ["desktop"],
              mappedComponents: 1,
              totalComponents: 1,
              taggedInteractiveNodes: 0,
              tokenizedNodes: 1,
              totalTokenWarnings: 1
            },
            gaps: [{ kind: "breakpoint", message: "No tablet breakpoint frame is linked." }]
          },
          componentContracts: [
            {
              figmaComponentName: "Primary Button",
              targetComponentName: "Button",
              snippets: [{ code: "<Button>Pay now</Button>" }]
            }
          ],
          publishReview: {
            summary: "snippet checkout-handoff targets github acme/web on feature/checkout PR 42.",
            diff: [],
            rawPayload: {},
            providerTarget: {
              provider: "github",
              destination: "acme/web",
              branch: "feature/checkout",
              pullRequestId: "42"
            },
            commitNote: "figops(snippet): review checkout-handoff",
            outboxDraft: {
              operation: "publish-snippet-review",
              payload: {}
            }
          },
          artifactBundle: {
            files: [
              { kind: "snippet", path: "snippets/mui.tsx" },
              { kind: "tokens", path: "tokens/selection.tokens.json" }
            ]
          },
          generationProfile: {
            id: "mui-profile",
            framework: "mui",
            importStyle: "named",
            accessibility: ["Generated snippets preserve labels."],
            tokenNaming: "dot"
          },
          deliveryProfile: {
            id: "tokens-to-docs-and-repo",
            tokenFile: "tokens/selection.tokens.json",
            styleDictionary: {
              transforms: ["attribute/cti", "name/cti/kebab"],
              platforms: ["css", "ts"]
            }
          },
          tokenSetSummary: {
            handoffScope: "Current selection",
            sets: [{ name: "color", tokenCount: 1, nodeCount: 1 }]
          },
          themeModeCoverage: {
            requiredModes: ["light", "dark"],
            coveredModes: ["light"],
            missing: [{ tokenName: "color.action.primary", modes: ["dark"] }],
            complete: false
          }
        } as TResponse;
      }

      return {} as TResponse;
    });
    const bridge = { send: send as unknown as PluginBridgeClient["send"], publish: vi.fn() };

    renderPanel(<CodeGenerationPanel bridge={bridge} />);
    fireEvent.click(screen.getByRole("button", { name: /Analyze selection/i }));

    const handoff = await screen.findByRole("region", { name: "Handoff preparation" });
    expect(within(handoff).getByText("Handoff summary")).toBeInTheDocument();
    expect(within(handoff).getByText("82% ready")).toBeInTheDocument();
    expect(within(handoff).getByText("2 token references")).toBeInTheDocument();
    expect(within(handoff).getByText("1 readiness gap")).toBeInTheDocument();
    expect(within(handoff).getByText("2 package files")).toBeInTheDocument();
    expect(within(handoff).getByText("Token details")).toBeInTheDocument();
    expect(within(handoff).getByText("Component contracts")).toBeInTheDocument();
    expect(within(handoff).getByText("Handoff Package")).toBeInTheDocument();
    expect(within(handoff).queryByText("Primary Button -> Button")).not.toBeInTheDocument();
    expect(within(handoff).queryByText("tokens/selection.tokens.json")).not.toBeInTheDocument();

    const tokenDetails = within(handoff).getByTestId("handoff-token-details");
    fireEvent.click(within(tokenDetails).getByText("Token details"));
    expect(within(tokenDetails).getByText("Token Inspector")).toBeInTheDocument();
    expect(within(tokenDetails).getByText("2 references")).toBeInTheDocument();
    expect(within(tokenDetails).getByText("Readiness 82")).toBeInTheDocument();
    expect(within(tokenDetails).getByText("Token set summary")).toBeInTheDocument();
    expect(within(tokenDetails).getByText("color: 1 tokens across 1 nodes")).toBeInTheDocument();
    expect(within(tokenDetails).getByText("Theme coverage")).toBeInTheDocument();
    expect(within(tokenDetails).getByText(/color\.action\.primary missing dark/)).toBeInTheDocument();
    expect(within(tokenDetails).getByLabelText("Token swatch color.action.primary #0033ff"))
      .toHaveStyle({ backgroundColor: "rgb(0, 51, 255)" });

    const contracts = within(handoff).getByTestId("handoff-component-contracts");
    fireEvent.click(within(contracts).getByText("Component contracts"));
    expect(within(contracts).getByText("Primary Button -> Button")).toBeInTheDocument();

    const handoffPackage = within(handoff).getByTestId("handoff-package-details");
    fireEvent.click(within(handoffPackage).getByText("Handoff Package"));
    const publishReview = within(handoffPackage).getByRole("region", { name: "Publish review" });
    expect(publishReview).toHaveTextContent("feature/checkout PR 42");
    expect(publishReview).toHaveTextContent("github -> acme/web");
    expect(publishReview).toHaveTextContent("publish-snippet-review");
    expect(within(handoffPackage).getByText("tokens/selection.tokens.json")).toBeInTheDocument();

    const advanced = within(handoff).getByTestId("handoff-advanced-details");
    expect(advanced).not.toHaveAttribute("open");
    fireEvent.click(within(advanced).getByText("Advanced delivery details"));
    expect(within(advanced).getByText("Generation profile")).toBeInTheDocument();
    expect(within(advanced).getByText(/mui uses named imports/)).toBeInTheDocument();
    expect(within(advanced).getByText(/Style Dictionary transforms attribute\/cti/)).toBeInTheDocument();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "codegen.getHandoffPreparation" })
    );
  });

  it("productizes token remapping and documentation payloads in the handoff panel", async () => {
    const clipboard = {
      writeText: vi.fn(async () => undefined)
    };
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: clipboard
    });
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "codegen.getHandoffPreparation") {
        return {
          tokenInspection: {
            summary: {
              totalReferences: 1,
              missingTokenWarnings: 0,
              implementationMismatches: 0
            },
            references: [
              {
                nodeId: "button",
                nodeName: "Primary Button",
                property: "fills",
                tokenName: "color.action.primary",
                fallbackValue: "#0033ff",
                implementationStatus: "match"
              }
            ]
          },
          readiness: {
            score: 94,
            coverage: {
              breakpoints: ["desktop", "mobile"],
              mappedComponents: 1,
              totalComponents: 1,
              taggedInteractiveNodes: 1,
              tokenizedNodes: 1,
              totalTokenWarnings: 0
            },
            gaps: []
          },
          tokenRemapIntents: [
            {
              id: "remap-color-action-primary",
              nodeId: "button",
              property: "fills",
              fromToken: "color.action.primary",
              toToken: "semantic.action.primary",
              reason: "Align implementation token naming before publish.",
              approved: true,
              destructiveCanvasRewrite: false
            }
          ],
          livingTokenDocumentation: {
            title: "Checkout token handoff",
            markdown:
              "# Checkout token handoff\n\n## Tokens\n\n- Primary Button `fills` -> `color.action.primary`"
          },
          designSystemReleaseDocumentation: {
            title: "Checkout design system release",
            markdown:
              "# Checkout design system release\n\n## Component Status\n\n| Component | Status | Token Coverage |\n| --- | --- | ---: |\n| Primary Button | Ready | 100% |"
          },
          componentContracts: [
            {
              figmaComponentName: "Primary Button",
              targetComponentName: "Button",
              snippets: [{ code: "<Button>Pay now</Button>" }]
            }
          ],
          publishReview: {
            summary: "Ready to publish checkout handoff.",
            commitNote: "figops(snippet): review checkout-handoff"
          },
          artifactBundle: {
            files: [
              { kind: "snippet", path: "snippets/mui.tsx" },
              { kind: "tokens", path: "tokens/selection.tokens.json" }
            ]
          },
          generationProfile: {
            id: "mui-profile",
            framework: "mui",
            importStyle: "named",
            accessibility: ["Generated snippets preserve labels."],
            tokenNaming: "dot"
          },
          deliveryProfile: {
            id: "tokens-to-docs-and-repo",
            tokenFile: "tokens/selection.tokens.json",
            styleDictionary: {
              transforms: ["attribute/cti"],
              platforms: ["css"]
            }
          },
          tokenSetSummary: {
            handoffScope: "Current selection",
            sets: [{ name: "color", tokenCount: 1, nodeCount: 1 }]
          },
          themeModeCoverage: {
            requiredModes: ["light", "dark"],
            coveredModes: ["light", "dark"],
            missing: [],
            complete: true
          }
        } as TResponse;
      }

      return {} as TResponse;
    });
    const bridge = { send: send as unknown as PluginBridgeClient["send"], publish: vi.fn() };

    renderPanel(<CodeGenerationPanel bridge={bridge} />);
    fireEvent.click(screen.getByRole("button", { name: /Analyze selection/i }));

    const handoff = await screen.findByRole("region", { name: "Handoff preparation" });
    const tokenDetails = within(handoff).getByTestId("handoff-token-details");
    fireEvent.click(within(tokenDetails).getByText("Token details"));

    const remap = within(tokenDetails).getByRole("region", { name: "Token remap review" });
    expect(remap).toHaveTextContent("color.action.primary -> semantic.action.primary");
    expect(remap).toHaveTextContent("Approved");
    expect(remap).toHaveTextContent("Canvas rewrite disabled until designer review.");

    const documentation = within(handoff).getByTestId("handoff-documentation");
    fireEvent.click(within(documentation).getByText("Documentation"));

    const livingDocs = within(documentation).getByRole("region", { name: "Living token documentation" });
    expect(livingDocs).toHaveTextContent("Checkout token handoff");
    expect(livingDocs).toHaveTextContent("Primary Button `fills` -> `color.action.primary`");
    fireEvent.click(within(livingDocs).getByRole("button", { name: "Copy living token docs" }));

    const releaseDocs = within(documentation).getByRole("region", { name: "Design system release docs" });
    expect(releaseDocs).toHaveTextContent("Checkout design system release");
    expect(releaseDocs).toHaveTextContent("Primary Button | Ready | 100%");
    fireEvent.click(within(releaseDocs).getByRole("button", { name: "Copy release docs" }));

    await waitFor(() => expect(clipboard.writeText).toHaveBeenCalledTimes(2));
    expect(clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining("# Checkout token handoff")
    );
    expect(clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining("# Checkout design system release")
    );
  });

  it("turns implementation comparison into a component workbench and playground", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "implementationIntake.getComponentWorkbench") {
        return {
          workbench: {
            suggestions: [
              {
                figmaComponentName: "Primary Button",
                suggestedTargetComponentName: "Button",
                confidence: 0.92,
                reason: "Existing component-map entry matches an implemented component."
              }
            ]
          },
          playground: [
            {
              figmaComponentName: "Primary Button",
              targetComponentName: "Button",
              variants: [{ name: "Variant", value: "Primary" }],
              implementationProps: { variant: "Primary", label: "Pay now" },
              storybookLinks: [{ storyId: "button--primary" }]
            }
          ],
          responsivePackage: {
            packageName: "Checkout",
            frames: [{ breakpoint: "desktop", frameName: "Checkout Desktop" }],
            missingBreakpoints: ["mobile", "tablet", "wide"]
          }
        } as TResponse;
      }

      return { sourceId: "ui", differences: [] } as TResponse;
    });
    const bridge = { send: send as unknown as PluginBridgeClient["send"], publish: vi.fn() };

    renderPanel(<ImplementationIntakePanel bridge={bridge} designAst={designAst} />);
    fireEvent.click(screen.getByText("Compare build source"));
    fireEvent.change(screen.getByLabelText("Build source"), {
      target: { value: '<Button variant="Primary" label="Pay now" />' }
    });
    fireEvent.click(screen.getByRole("button", { name: "Build Component Map" }));

    const workbench = await screen.findByRole("region", { name: "Component map suggestions" });
    expect(within(workbench).getByText("Primary Button -> Button")).toBeInTheDocument();
    expect(within(workbench).getByText("92% confidence")).toBeInTheDocument();
    expect(within(workbench).getByText("button--primary")).toBeInTheDocument();
    expect(within(workbench).getByText(/Missing mobile, tablet, wide/)).toBeInTheDocument();
  });

  it("productizes multi-screen handoff, Storybook preview, and design-change comparison", async () => {
    const multiScreenAst: DesignAst = {
      sourceNodeIds: ["mobile", "desktop"],
      warnings: [],
      roots: [
        {
          id: "mobile",
          kind: "component",
          name: "Checkout Mobile",
          sourceType: "FRAME",
          tokens: [],
          children: [],
          component: {
            figmaComponentName: "Checkout Screen",
            targetComponentName: "CheckoutScreen",
            variants: [{ name: "Breakpoint", value: "mobile" }],
            props: {}
          }
        },
        {
          id: "desktop",
          kind: "component",
          name: "Checkout Desktop",
          sourceType: "FRAME",
          tokens: [],
          children: [],
          component: {
            figmaComponentName: "Checkout Screen",
            targetComponentName: "CheckoutScreen",
            variants: [{ name: "Breakpoint", value: "desktop" }],
            props: {}
          }
        }
      ]
    };
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "implementationIntake.getComponentWorkbench") {
        return {
          workbench: {
            suggestions: [
              {
                figmaComponentName: "Checkout Screen",
                suggestedTargetComponentName: "CheckoutScreen",
                confidence: 0.91,
                reason: "Existing component-map entry matches an implemented component.",
                manualOverride: false
              }
            ]
          },
          playground: [
            {
              figmaComponentName: "Checkout Screen",
              targetComponentName: "CheckoutScreen",
              variants: [{ name: "Breakpoint", value: "desktop" }],
              implementationProps: { breakpoint: "desktop" },
              storybookLinks: [
                {
                  storyId: "checkout-screen--desktop",
                  storyUrl:
                    "https://storybook.example.com/?path=/story/checkout-screen--desktop",
                  args: { breakpoint: "desktop" }
                }
              ]
            }
          ],
          responsivePackage: {
            packageName: "Checkout",
            frames: [
              { breakpoint: "mobile", nodeId: "mobile", frameName: "Checkout Mobile" },
              { breakpoint: "desktop", nodeId: "desktop", frameName: "Checkout Desktop" }
            ],
            missingBreakpoints: ["tablet", "wide"]
          },
          versionComparison: {
            handoffId: "handoff-previous",
            changed: true,
            summary: "2 changes since the last reviewed handoff.",
            groups: [
              {
                kind: "token",
                changes: [
                  {
                    path: "Checkout Screen.tokens.fills",
                    before: "color.action.old",
                    after: "color.action.primary"
                  }
                ]
              },
              {
                kind: "layout",
                changes: [{ path: "Checkout Desktop.layout.gap", before: 8, after: 12 }]
              }
            ]
          }
        } as TResponse;
      }

      return { sourceId: "ui", differences: [] } as TResponse;
    });
    const bridge = { send: send as unknown as PluginBridgeClient["send"], publish: vi.fn() };

    renderPanel(<ImplementationIntakePanel bridge={bridge} designAst={multiScreenAst} />);
    fireEvent.click(screen.getByText("Compare build source"));
    fireEvent.change(screen.getByLabelText("Build source"), {
      target: { value: '<CheckoutScreen storyId="checkout-screen--desktop" />' }
    });
    fireEvent.click(screen.getByRole("button", { name: "Build Component Map" }));

    const screens = await screen.findByRole("region", { name: "Multi-screen handoff" });
    expect(screens).toHaveTextContent("Checkout Mobile");
    expect(screens).toHaveTextContent("Checkout Desktop");
    expect(screens).toHaveTextContent("Missing tablet, wide");

    const preview = screen.getByRole("region", { name: "Storybook implementation preview" });
    expect(within(preview).getByRole("link", { name: "Open checkout-screen--desktop" }))
      .toHaveAttribute(
        "href",
        "https://storybook.example.com/?path=/story/checkout-screen--desktop"
      );
    expect(within(preview).getByTitle("Storybook preview CheckoutScreen")).toHaveAttribute(
      "sandbox",
      "allow-forms allow-modals allow-popups allow-scripts"
    );

    const comparison = screen.getByRole("region", { name: "Design change comparison" });
    expect(comparison).toHaveTextContent("2 changes since the last reviewed handoff.");
    expect(comparison).toHaveTextContent("Checkout Desktop.layout.gap");
    expect(comparison).toHaveTextContent("8 -> 12");
  });

  it("lets QA approve and reject local visual baselines from the QA panel", async () => {
    let latestStatus: "accepted" | "rejected" = "accepted";
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "visualQa.captureOverlay") {
        return { opacity: 0.5, position: { x: 0, y: 0 } } as TResponse;
      }
      if (message.type === "visualQa.approveBaseline") {
        latestStatus = message.status;
        return {
          id: "baseline-1",
          status: message.status,
          comment: message.comment,
          viewport: { name: "desktop", width: 1440, height: 900 }
        } as TResponse;
      }
      if (message.type === "visualQa.getBaselineSummary") {
        return {
          accepted: latestStatus === "accepted" ? 1 : 0,
          rejected: latestStatus === "rejected" ? 1 : 0,
          latestStatus,
          viewportLabels: ["desktop 1440x900"]
        } as TResponse;
      }

      return {} as TResponse;
    });
    const bridge = { send: send as unknown as PluginBridgeClient["send"], publish: vi.fn() };

    renderPanel(<VisualQaPanel bridge={bridge} />);
    fireEvent.click(screen.getByRole("button", { name: "Accept Baseline" }));

    const baseline = await screen.findByRole("region", { name: "Visual baseline approvals" });
    expect(within(baseline).getByText("1 accepted")).toBeInTheDocument();
    expect(within(baseline).getByText("Latest accepted")).toBeInTheDocument();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "visualQa.approveBaseline", status: "accepted" })
    );

    fireEvent.change(screen.getByLabelText("Baseline note"), {
      target: { value: "Mobile button wraps before the icon." }
    });
    fireEvent.click(screen.getByRole("button", { name: "Reject Baseline" }));

    await screen.findByText("1 rejected");
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "visualQa.approveBaseline",
        status: "rejected",
        comment: "Mobile button wraps before the icon."
      })
    );
  });

  it("surfaces handoff lifecycle controls in the task panel", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "task.getOutboxReadModel") {
        return {
          entries: [],
          hasQueuedWrites: false,
          openPluginToSyncMessage:
            "Open this Figma file and run the plugin to retry pending sync items."
        } as TResponse;
      }
      if (message.type === "task.pushHandoffStatus") {
        return true as TResponse;
      }

      return {
        item: null,
        developmentFeed: null,
        acceptanceCriteria: { label: "Acceptance Criteria", isEmpty: true },
        developmentStatus: { pullRequestBadges: [], commitMessages: [], branchNames: [] },
        freshnessBadges: []
      } as TResponse;
    });
    const bridge = { send: send as unknown as PluginBridgeClient["send"], publish: vi.fn() };

    renderPanel(<TaskPanel bridge={bridge} />);
    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), {
      target: { value: "ADO-42" }
    });
    const lifecycle = await screen.findByRole("region", { name: "Handoff status" });
    fireEvent.change(within(lifecycle).getByLabelText("Status"), {
      target: { value: "needs-review" }
    });
    fireEvent.click(within(lifecycle).getByRole("button", { name: "Push status" }));

    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "task.pushHandoffStatus",
          status: "Needs review"
        })
      )
    );
  });
});
