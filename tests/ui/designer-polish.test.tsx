import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { App } from "@app/index";
import { createFigOpsQueryClient } from "@app/queryClient";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { CodeGenerationPanel } from "@modules/code-generation";
import { ImplementationIntakePanel } from "@modules/implementation-intake";
import { TaskPanel } from "@modules/task-management";

const renderPanel = (ui: ReactNode) =>
  render(<QueryClientProvider client={createFigOpsQueryClient()}>{ui}</QueryClientProvider>);

const createDesignerBridge = (): PluginBridgeClient => ({
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "task.getOutboxReadModel") {
      return {
        entries: [
          {
            id: "outbox-1",
            operationLabel: "Comment on UX-12",
            status: "failed",
            statusLabel: "failed",
            attemptLabel: "1 of 3 attempts",
            canRetry: true,
            canDiscard: true,
            lastError: "Provider unavailable.",
            redactedFieldLabels: [],
            safeDiagnostic: "{}"
          }
        ],
        hasQueuedWrites: true,
        openPluginToSyncMessage:
          "Open this Figma file and run the plugin to retry pending sync items."
      } as TResponse;
    }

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
              implementationStatus: "matched"
            }
          ]
        },
        readiness: {
          score: 92,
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
  }) as unknown as PluginBridgeClient["send"],
  publish: vi.fn()
});

describe("designer-focused UI polish", () => {
  it("uses designer-facing workflow labels on the home shell", async () => {
    render(<App bridge={createDesignerBridge()} />);

    expect(screen.getByRole("heading", { name: "Start handoff" })).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();

    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    expect(within(workflow).getByText("Step 1 of 9")).toBeInTheDocument();
    expect(within(workflow).getByRole("heading", { name: "Overview" })).toBeInTheDocument();
    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");
    fireEvent.click(within(workflowMenu).getByText("Steps"));
    expect(within(workflowMenu).getByRole("button", { name: "Overview" })).toBeInTheDocument();
    expect(within(workflowMenu).getByRole("button", { name: "Map" })).toBeInTheDocument();
    expect(within(workflowMenu).getByRole("button", { name: "Verify" })).toBeInTheDocument();
    expect(within(workflow).queryByRole("button", { name: /Intake/ })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /Pending Sync 1/ })).toBeInTheDocument();
    expect(screen.queryByText(/queued writes/i)).not.toBeInTheDocument();
  });

  it("presents pending sync as a designer-readable recovery drawer", async () => {
    render(<App bridge={createDesignerBridge()} />);

    fireEvent.click(await screen.findByRole("button", { name: /Pending Sync 1/ }));

    const drawer = screen.getByRole("region", { name: "Pending sync" });
    expect(within(drawer).getByRole("heading", { name: "Pending Sync" })).toBeInTheDocument();
    expect(drawer).toHaveTextContent("1 item needs attention");
    expect(drawer).toHaveTextContent("Comment on UX-12");
    expect(drawer).not.toHaveTextContent("Sync Center");
  });

  it("shows token swatches and keeps delivery mechanics tucked behind advanced details", async () => {
    renderPanel(<CodeGenerationPanel bridge={createDesignerBridge()} />);

    expect(screen.getByRole("heading", { name: "Handoff package" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Code Generation" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Analyze selection/i }));

    const handoff = await screen.findByRole("region", { name: "Handoff preparation" });
    const tokenDetails = within(handoff).getByTestId("handoff-token-details");
    fireEvent.click(within(tokenDetails).getByText("Token details"));
    const swatch = within(tokenDetails).getByLabelText(
      "Token swatch color.action.primary #0033ff"
    );
    expect(swatch).toHaveStyle({ backgroundColor: "rgb(0, 51, 255)" });
    expect(within(handoff).getByText("Handoff Package")).toBeInTheDocument();
    expect(within(handoff).queryByText("Artifact Bundle")).not.toBeInTheDocument();

    const advanced = within(handoff).getByTestId("handoff-advanced-details");
    expect(advanced).not.toHaveAttribute("open");
    expect(within(advanced).getByText("Advanced delivery details")).toBeInTheDocument();
    expect(within(advanced).queryByText("Generated snippets preserve labels."))
      .not.toBeInTheDocument();

    fireEvent.click(within(advanced).getByText("Advanced delivery details"));

    expect(advanced).toHaveAttribute("open");
    expect(within(advanced).getByText("Generated snippets preserve labels."))
      .toBeInTheDocument();
  });

  it("keeps component mapping primary and source comparison secondary", () => {
    renderPanel(<ImplementationIntakePanel bridge={createDesignerBridge()} />);

    expect(screen.getByRole("heading", { name: "Component map" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Build Component Map" })).toHaveClass(
      "button-primary"
    );
    expect(screen.getByText("Compare build source")).toBeInTheDocument();
    expect(screen.queryByLabelText("Build source")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Compare build source"));

    expect(screen.getByLabelText("Code source type")).toBeInTheDocument();
    expect(screen.getByLabelText("Build source")).toBeInTheDocument();
    expect(screen.queryByText("Implementation Intake")).not.toBeInTheDocument();
  });

  it("uses handoff status language instead of lifecycle jargon in task controls", async () => {
    renderPanel(<TaskPanel bridge={createDesignerBridge()} />);

    expect(screen.getByRole("heading", { name: "Linked task" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Task Management" })).not.toBeInTheDocument();
    expect(screen.getByText("Task actions unlock after a ticket or sprint is entered."))
      .toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), {
      target: { value: "UX-42" }
    });

    const status = await screen.findByRole("region", { name: "Handoff status" });
    expect(within(status).getByRole("heading", { name: "Handoff Status" })).toBeInTheDocument();
    expect(within(status).getByLabelText("Status")).toBeInTheDocument();
    expect(within(status).getByRole("button", { name: "Push status" })).toBeInTheDocument();
    expect(status).not.toHaveTextContent("Lifecycle");
  });
});
