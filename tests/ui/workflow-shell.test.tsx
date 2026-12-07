import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "@app/index";
import { createFigOpsQueryClient } from "@app/queryClient";
import { workflowMap } from "@app/workflows/WorkflowMap";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";

const renderApp = (bridge: PluginBridgeClient) =>
  render(
    <QueryClientProvider client={createFigOpsQueryClient()}>
      <App bridge={bridge} />
    </QueryClientProvider>
  );

const createWorkflowBridge = (
  overrides: Partial<Record<string, (message: any) => unknown | Promise<unknown>>> = {}
): PluginBridgeClient => {
  const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    const override = overrides[message.type];
    if (override) {
      return (await override(message)) as TResponse;
    }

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
            safeDiagnostic: "{\"id\":\"outbox-1\",\"operation\":\"task.addComment\"}"
          }
        ],
        hasQueuedWrites: true,
        openPluginToSyncMessage:
          "Open this Figma file and run the plugin to retry pending sync items."
      } as TResponse;
    }

    if (message.type === "codegen.getSelectionSnapshot") {
      return {
        selectedNodeIds: [],
        nodes: []
      } as TResponse;
    }

    if (message.type === "task.getLinkedTask") {
      return null as TResponse;
    }

    if (message.type === "task.replayQueuedWrite") {
      return { id: message.entryId, status: "succeeded" } as TResponse;
    }

    if (message.type === "task.discardQueuedWrite") {
      return { id: message.entryId, status: "discarded" } as TResponse;
    }

    if (message.type === "app.resizePluginUi") {
      return true as TResponse;
    }

    if (message.type === "app.getUiPreferences") {
      return {
        lastWorkflow: "home",
        sizePreset: "standard"
      } as TResponse;
    }

    if (message.type === "app.updateUiPreferences") {
      return {
        lastWorkflow: "home",
        sizePreset: "standard",
        ...message.preferences
      } as TResponse;
    }

    if (message.type === "settings.getSettingsPanelReadModel") {
      return {
        settings: {
          activeProvider: "azure-devops",
          activeIssueTracker: "azure-devops",
          activeSourceControl: "azure-devops",
          componentMap: { entries: [] },
          credentials: {},
          defaultFramework: "mudBlazor",
          fieldMappings: [],
          qa: { allowedOrigins: [] }
        },
        componentMapJson: "[]",
        credentialSections: []
      } as TResponse;
    }

    if (message.type === "task.getLocalAuditTimeline") {
      return {
        fileKey: "current-file",
        entries: [],
        hasEntries: false
      } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"];

  return { send, publish: vi.fn() };
};

const emptyOutboxReadModel = () => ({
  entries: [],
  hasQueuedWrites: false,
  openPluginToSyncMessage:
    "Open this Figma file and run the plugin to retry pending sync items."
});

const linkedTaskReadModel = () => ({
  provider: "azure-devops",
  id: "42",
  key: "UX-42",
  title: "Checkout form",
  state: "Ready for QA",
  comments: [],
  pullRequests: [],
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

describe("workflow shell", () => {
  it("opens on a selection-aware handoff home with a guided workflow", async () => {
    renderApp(createWorkflowBridge());

    expect(screen.getByRole("heading", { name: "Start handoff" })).toBeInTheDocument();
    const overviewPanel = screen.getByRole("region", { name: "Overview workflow panel" });
    expect(within(overviewPanel).getByRole("region", { name: "Current selection" })).toHaveTextContent(
      "Select a frame to start"
    );
    const packageReadiness = within(overviewPanel).getByRole("region", {
      name: "Handoff package readiness"
    });
    expect(within(packageReadiness).getByRole("heading", { name: "Handoff Package" }))
      .toBeInTheDocument();
    expect(packageReadiness).toHaveTextContent("Needs selection");
    expect(packageReadiness).toHaveTextContent("Selection snapshot");
    expect(packageReadiness).toHaveTextContent("Linked task context");
    expect(packageReadiness).toHaveTextContent("Code and tokens");
    expect(packageReadiness).toHaveTextContent("Pending Sync");
    expect(packageReadiness).toHaveTextContent("Build evidence");
    expect(packageReadiness).not.toHaveTextContent("Artifact Bundle");
    const readiness = within(overviewPanel).getByRole("list", { name: "Handoff readiness" });
    expect(within(readiness).getByText("Current selection")).toBeInTheDocument();
    expect(within(readiness).getByText("Provider access")).toBeInTheDocument();
    expect(within(readiness).getByText("Handoff Package")).toBeInTheDocument();
    expect(overviewPanel.textContent?.indexOf("Select a frame to start."))
      .toBeLessThan(overviewPanel.textContent?.indexOf("Next step") ?? Infinity);
    expect(screen.getByTestId("handoff-home-status-details")).not.toHaveAttribute("open");

    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    expect(workflow).toHaveClass("workflow-command-bar");
    expect(within(workflow).getByText("Step 1 of 9")).toBeInTheDocument();
    expect(within(workflow).getByRole("heading", { name: "Overview" })).toBeInTheDocument();
    expect(workflow).not.toHaveTextContent("Review current-file status and the next useful move.");
    expect(within(workflow).getByText("Help for this step")).toBeVisible();
    expect(within(workflow).queryByRole("button", { name: "Back unavailable" }))
      .not.toBeInTheDocument();
    expect(workflow).not.toHaveTextContent("Suggested action");
    expect(within(workflow).queryByRole("region", { name: "Suggested action" }))
      .not.toBeInTheDocument();
    expect(within(workflow).queryByRole("button", { name: "Link" })).not.toBeInTheDocument();

    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");
    fireEvent.click(within(workflowMenu).getByText("Steps"));
    ["Overview", "Connect", "Link", "Prepare", "Map", "Generate", "Sync", "Verify", "Status"]
      .forEach((step) => {
        expect(within(workflowMenu).getByRole("button", { name: step })).toBeInTheDocument();
      });

    const details = screen.getByTestId("handoff-home-progressive-details");
    expect(details).not.toHaveAttribute("open");
    fireEvent.click(within(details).getByText("Handoff path"));
    expect(details).toHaveAttribute("open");
    expect(within(details).getByRole("list", { name: "Workflow path" })).toBeInTheDocument();
    expect(details).toHaveTextContent("Connect provider");
    expect(details).not.toHaveTextContent("Why this matters");
    expect(details).not.toHaveTextContent("Evidence needed");
    expect(details).not.toHaveTextContent("Release rule");
    expect(details).not.toHaveTextContent("manual pilot walkthrough");
    [
      "Connect provider",
      "Link real work item",
      "Read acceptance criteria",
      "Generate first handoff package",
      "Review pending sync",
      "Verify build or record QA decision"
    ].forEach((milestone) => {
      expect(within(details).getAllByText(milestone).length).toBeGreaterThan(0);
      expect(within(details).queryByRole("button", { name: milestone })).not.toBeInTheDocument();
    });

    const statusDetails = screen.getByTestId("handoff-home-status-details");
    fireEvent.click(within(statusDetails).getByText("Status snapshot"));
    expect(within(statusDetails).getByText("Connection")).toBeInTheDocument();

    fireEvent.click(within(workflowMenu).getByRole("button", { name: "Link" }));
    expect(screen.getByRole("region", { name: "Link workflow panel" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Linked task" })).toBeInTheDocument();
  });

  it("shows a no-selection home state with an explicit setup action", async () => {
    renderApp(
      createWorkflowBridge({
        "task.getOutboxReadModel": () => emptyOutboxReadModel()
      })
    );

    const currentSelection = await screen.findByRole("region", {
      name: "Current selection"
    });
    expect(currentSelection).toHaveTextContent("No frame selected");
    expect(currentSelection).toHaveTextContent("Select a frame to start.");
    const packageReadiness = screen.getByRole("region", {
      name: "Handoff package readiness"
    });
    expect(packageReadiness).toHaveTextContent("Select a frame to create the first reviewable handoff package.");
    expect(packageReadiness).toHaveTextContent("Selection snapshot");
    expect(packageReadiness).toHaveTextContent("Needs attention");
    expect(packageReadiness).toHaveTextContent("Build evidence");
    expect(screen.getByText("No selected frame")).toBeInTheDocument();
    expect(screen.getAllByText("Clear").length).toBeGreaterThan(0);

    const nextAction = screen.getByRole("region", { name: "Home next action" });
    expect(
      within(nextAction).getByRole("button", { name: "Connect providers" })
    ).toBeInTheDocument();
    expect(nextAction).toHaveTextContent("Next step");
    expect(nextAction).toHaveTextContent("Connect your work tracker before linking frames to tasks.");
    expect(screen.queryByRole("button", { name: /Pending Sync 0/ })).not.toBeInTheDocument();
  });

  it("shows selected-frame home state and offers task linking", async () => {
    const bridge = createWorkflowBridge({
      "codegen.getSelectionSnapshot": () => ({
        selectedNodeIds: ["frame-1"],
        nodes: [{ id: "frame-1", name: "Checkout Desktop", type: "FRAME" }]
      }),
      "task.getLinkedTask": () => null,
      "task.getOutboxReadModel": () => emptyOutboxReadModel()
    });

    renderApp(bridge);

    expect(await screen.findByText("Checkout Desktop")).toBeInTheDocument();
    const currentSelection = await screen.findByRole("region", {
      name: "Current selection"
    });
    expect(currentSelection).toHaveTextContent("Checkout Desktop");
    expect(currentSelection).toHaveTextContent("FRAME selected");
    const packageReadiness = screen.getByRole("region", {
      name: "Handoff package readiness"
    });
    expect(packageReadiness).toHaveTextContent("Needs task link");
    expect(packageReadiness).toHaveTextContent("Checkout Desktop is ready.");
    expect(packageReadiness).toHaveTextContent("No task linked.");
    expect(screen.getByText("Not linked")).toBeInTheDocument();

    await waitFor(() =>
      expect(bridge.send).toHaveBeenCalledWith(
        expect.objectContaining({
          selectedNodeId: "frame-1",
          type: "task.getLinkedTask"
        })
      )
    );

    fireEvent.click(screen.getByRole("button", { name: "Link selected frame" }));
    expect(screen.getByRole("region", { name: "Link workflow panel" })).toBeInTheDocument();
  });

  it("shows linked-task home state and offers handoff preparation", async () => {
    renderApp(
      createWorkflowBridge({
        "codegen.getSelectionSnapshot": () => ({
          selectedNodeIds: ["frame-1"],
          nodes: [{ id: "frame-1", name: "Checkout Desktop", type: "FRAME" }]
        }),
        "task.getLinkedTask": () => linkedTaskReadModel(),
        "task.getOutboxReadModel": () => emptyOutboxReadModel()
      })
    );

    expect(await screen.findByText("UX-42")).toBeInTheDocument();
    expect(screen.getByText("Checkout form - Ready for QA")).toBeInTheDocument();
    const packageReadiness = screen.getByRole("region", {
      name: "Handoff package readiness"
    });
    expect(packageReadiness).toHaveTextContent("Ready to prepare");
    expect(packageReadiness).toHaveTextContent("UX-42 is linked.");
    expect(packageReadiness).toHaveTextContent("Prepare handoff to generate snippets and token specs.");

    fireEvent.click(screen.getByRole("button", { name: "Prepare handoff" }));
    expect(screen.getByRole("region", { name: "Prepare workflow panel" })).toBeInTheDocument();
  });

  it("promotes pending sync to the home next action and opens the sync drawer", async () => {
    renderApp(
      createWorkflowBridge({
        "task.getOutboxReadModel": () => ({
          entries: [
            {
              id: "outbox-1",
              operationLabel: "Comment on UX-42",
              status: "failed",
              statusLabel: "failed",
              attemptLabel: "1 of 3 attempts",
              canRetry: true,
              canDiscard: true,
              lastError: "Provider unavailable.",
              redactedFieldLabels: [],
              safeDiagnostic: "{}"
            },
            {
              id: "outbox-2",
              operationLabel: "Push status to UX-42",
              status: "pending",
              statusLabel: "pending",
              attemptLabel: "0 of 3 attempts",
              canRetry: true,
              canDiscard: true,
              redactedFieldLabels: [],
              safeDiagnostic: "{}"
            }
          ],
          hasQueuedWrites: true,
          openPluginToSyncMessage:
            "Open this Figma file and run the plugin to retry pending sync items."
        })
      })
    );

    expect(await screen.findByText("2 pending")).toBeInTheDocument();
    const packageReadiness = screen.getByRole("region", {
      name: "Handoff package readiness"
    });
    expect(packageReadiness).toHaveTextContent("Needs sync review");
    expect(packageReadiness).toHaveTextContent("2 queued updates need review.");
    expect(screen.getByRole("button", { name: /Pending Sync 2/ })).toBeInTheDocument();
    const nextAction = screen.getByRole("region", { name: "Home next action" });
    expect(
      within(nextAction).getByRole("button", { name: "Sync pending work" })
    ).toBeInTheDocument();

    fireEvent.click(within(nextAction).getByRole("button", { name: "Sync pending work" }));
    const drawer = screen.getByRole("region", { name: "Pending sync" });
    expect(drawer).toHaveTextContent("2 items need attention");
    expect(drawer).toHaveTextContent("Comment on UX-42");
  });

  it("keeps workflow navigation stable and concise across all stages", async () => {
    renderApp(createWorkflowBridge());

    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");

    expect(workflow).toHaveClass("workflow-stepper-stable");
    expect(workflow).toHaveClass("workflow-guide-compact");
    expect(workflow).toHaveClass("workflow-command-bar");
    expect(within(workflow).getByText("Step 1 of 9")).toBeInTheDocument();
    expect(within(workflow).queryByRole("button", { name: "Prepare" })).not.toBeInTheDocument();
    expect(workflow).not.toHaveTextContent(workflowMap.workflows[0].description);

    fireEvent.click(within(workflowMenu).getByText("Steps"));
    fireEvent.click(within(workflowMenu).getByRole("button", { name: "Prepare" }));

    expect(workflow).toHaveClass("workflow-stepper-stable");
    expect(workflow).toHaveClass("workflow-guide-compact");
    expect(within(workflow).getByText("Step 4 of 9")).toBeInTheDocument();
    expect(within(workflow).getByRole("heading", { name: "Prepare" })).toBeInTheDocument();
    expect(workflow).toHaveTextContent("Click Analyze selection");
    expect(workflow).not.toHaveTextContent(workflowMap.workflows[3].description);
    expect(screen.getByRole("region", { name: "Prepare workflow panel" })).toBeInTheDocument();
  });

  it("announces active workflow stage changes through a polite live region", async () => {
    renderApp(createWorkflowBridge());

    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    const announcement = within(workflow).getByRole("status", {
      name: "Workflow stage"
    });
    expect(announcement).toHaveAttribute("aria-live", "polite");
    expect(announcement).toHaveTextContent("Overview workflow active.");
    expect(announcement).toHaveTextContent("Click Connect providers");

    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");
    fireEvent.click(within(workflowMenu).getByText("Steps"));
    fireEvent.click(within(workflowMenu).getByRole("button", { name: "Verify" }));

    expect(announcement).toHaveTextContent("Verify workflow active.");
    expect(announcement).toHaveTextContent("Click Load preview");
  });

  it("makes documentation publishing reachable from Sync without adding another workflow step", async () => {
    renderApp(
      createWorkflowBridge({
        "task.getOutboxReadModel": () => emptyOutboxReadModel()
      })
    );

    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");

    fireEvent.click(within(workflowMenu).getByText("Steps"));
    fireEvent.click(within(workflowMenu).getByRole("button", { name: "Sync" }));

    expect(screen.getByRole("region", { name: "Sync workflow panel" })).toBeInTheDocument();
    const syncPanel = screen.getByRole("region", { name: "Sync workflow panel" });
    expect(within(syncPanel).getByRole("heading", { name: "Publish docs" }))
      .toBeInTheDocument();
    expect(within(syncPanel).getByRole("button", { name: "Publish documentation" }))
      .toBeInTheDocument();
    expect(syncPanel.textContent?.indexOf("Publish documentation"))
      .toBeLessThan(syncPanel.textContent?.indexOf("Documentation provider") ?? Infinity);
    expect(within(workflow).getByText("Step 7 of 9")).toBeInTheDocument();
  });

  it("uses one global workflow navigation surface instead of duplicate next buttons", async () => {
    renderApp(createWorkflowBridge());

    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    expect(screen.queryByRole("contentinfo", { name: "Workflow actions" }))
      .not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Next:/ })).not.toBeInTheDocument();

    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");
    fireEvent.click(within(workflowMenu).getByText("Steps"));
    fireEvent.click(within(workflowMenu).getByRole("button", { name: "Prepare" }));
    expect(screen.getByRole("region", { name: "Prepare workflow panel" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Next:/ })).not.toBeInTheDocument();
  });

  it("keeps workflow focus on menu and back navigation commands instead of jumping into panels", async () => {
    renderApp(createWorkflowBridge());

    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");
    fireEvent.click(within(workflowMenu).getByText("Steps"));
    const prepareStep = within(workflowMenu).getByRole("button", { name: "Prepare" });
    prepareStep.focus();
    fireEvent.click(prepareStep);
    expect(screen.getByRole("region", { name: "Prepare workflow panel" })).toBeInTheDocument();
    expect(within(workflowMenu).getByText("Steps")).toHaveFocus();

    const back = within(workflow).getByRole("button", { name: "Back to Link" });
    back.focus();
    fireEvent.click(back);
    expect(screen.getByRole("region", { name: "Link workflow panel" })).toBeInTheDocument();
    expect(back).toHaveFocus();
    expect(screen.queryByRole("button", { name: /Next:/ })).not.toBeInTheDocument();
  });

  it("carries the linked task context from Link into Status", async () => {
    renderApp(createWorkflowBridge());

    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");
    fireEvent.click(within(workflowMenu).getByText("Steps"));
    fireEvent.click(within(workflowMenu).getByRole("button", { name: "Link" }));
    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), {
      target: { value: "UX-42" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Fetch task" }));

    fireEvent.click(within(workflowMenu).getByText("Steps"));
    fireEvent.click(within(workflowMenu).getByRole("button", { name: "Status" }));

    expect(screen.getByRole("region", { name: "Status workflow panel" })).toBeInTheDocument();
    expect(screen.getByLabelText("Ticket ID / Key")).toHaveValue("UX-42");
  });

  it("shows a compact pending sync drawer with explicit retry and discard actions plus copy diagnostics", async () => {
    const clipboard = {
      writeText: vi.fn(async () => undefined)
    };
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: clipboard
    });
    const bridge = createWorkflowBridge();
    renderApp(bridge);

    const syncButton = await screen.findByRole("button", { name: /Pending Sync 1/ });
    fireEvent.click(syncButton);

    const drawer = screen.getByRole("region", { name: "Pending sync" });
    expect(drawer).toHaveTextContent("Comment on UX-12");
    expect(drawer).toHaveTextContent("Provider unavailable.");

    fireEvent.click(within(drawer).getByRole("button", { name: "Copy safe diagnostics outbox-1" }));
    await waitFor(() =>
      expect(clipboard.writeText).toHaveBeenCalledWith(
        "{\"id\":\"outbox-1\",\"operation\":\"task.addComment\"}"
      )
    );
    expect(within(drawer).getByRole("status", { name: "Sync center feedback" }))
      .toHaveTextContent("Safe diagnostics copied.");

    fireEvent.click(within(drawer).getByRole("button", { name: "Retry pending sync outbox-1" }));
    await waitFor(() =>
      expect(bridge.send).toHaveBeenCalledWith(
        expect.objectContaining({ entryId: "outbox-1", type: "task.replayQueuedWrite" })
      )
    );
    expect(within(drawer).getByRole("status", { name: "Sync center feedback" }))
      .toHaveTextContent("Pending Sync item retried.");

    fireEvent.click(within(drawer).getByRole("button", { name: "Discard pending sync outbox-1" }));
    await waitFor(() =>
      expect(bridge.send).toHaveBeenCalledWith(
        expect.objectContaining({ entryId: "outbox-1", type: "task.discardQueuedWrite" })
      )
    );
    expect(within(drawer).getByRole("status", { name: "Sync center feedback" }))
      .toHaveTextContent("Pending Sync item discarded.");
  });

  it("locks retry and discard for the same pending sync row while a sync action is pending", async () => {
    let resolveReplay: ((value: unknown) => void) | undefined;
    const bridge = createWorkflowBridge({
      "task.replayQueuedWrite": (message) =>
        new Promise((resolve) => {
          resolveReplay = () => resolve({ id: message.entryId, status: "succeeded" });
        })
    });
    renderApp(bridge);

    fireEvent.click(await screen.findByRole("button", { name: /Pending Sync 1/ }));
    const drawer = screen.getByRole("region", { name: "Pending sync" });
    const retry = within(drawer).getByRole("button", { name: "Retry pending sync outbox-1" });
    const discard = within(drawer).getByRole("button", { name: "Discard pending sync outbox-1" });

    fireEvent.click(retry);

    await waitFor(() => expect(retry).toBeDisabled());
    expect(discard).toBeDisabled();

    resolveReplay?.({});
    await waitFor(() => expect(retry).toBeEnabled());
  });

  it("toggles the plugin between expanded and minimized panel sizes", async () => {
    let resolveResize: ((value: boolean) => void) | undefined;
    const bridge = createWorkflowBridge({
      "app.resizePluginUi": () =>
        new Promise<boolean>((resolve) => {
          resolveResize = resolve;
        })
    });

    renderApp(bridge);

    const minimize = screen.getByRole("button", { name: "Minimize panel" });
    fireEvent.click(minimize);

    expect(minimize).toBeDisabled();
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({
        preset: "compact",
        size: { height: 640, width: 380 },
        type: "app.resizePluginUi"
      })
    );

    resolveResize?.(true);
    const expand = await screen.findByRole("button", { name: "Expand panel" });
    await waitFor(() => expect(expand).toBeEnabled());
    await waitFor(() =>
      expect(bridge.send).toHaveBeenCalledWith(
        expect.objectContaining({
          preferences: { sizePreset: "compact" },
          type: "app.updateUiPreferences"
        })
      )
    );

    fireEvent.click(expand);
    expect(bridge.send).toHaveBeenCalledWith(
      expect.objectContaining({
        preset: "standard",
        size: { height: 720, width: 520 },
        type: "app.resizePluginUi"
      })
    );
  });

  it("surfaces panel resize failures as user-visible feedback", async () => {
    const bridge = createWorkflowBridge({
      "app.resizePluginUi": () => Promise.reject(new Error("resize denied"))
    });

    renderApp(bridge);

    fireEvent.click(screen.getByRole("button", { name: "Minimize panel" }));

    expect(await screen.findByRole("alert", { name: "Panel size feedback" }))
      .toHaveTextContent("Panel size could not be changed.");
    expect(screen.getByRole("button", { name: "Minimize panel" })).toBeEnabled();
  });

  it("restores persisted workflow and size preferences, then persists later chrome changes", async () => {
    const bridge = createWorkflowBridge({
      "app.getUiPreferences": () => ({
        lastWorkflow: "tasks",
        sizePreset: "compact"
      }),
      "app.updateUiPreferences": (message) => ({
        lastWorkflow: "tasks",
        sizePreset: "compact",
        ...message.preferences
      })
    });

    renderApp(bridge);

    expect(await screen.findByRole("button", { name: "Expand panel" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Link workflow panel" })).toBeInTheDocument();

    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");
    fireEvent.click(within(workflowMenu).getByText("Steps"));
    fireEvent.click(within(workflowMenu).getByRole("button", { name: "Prepare" }));

    await waitFor(() =>
      expect(bridge.send).toHaveBeenCalledWith(
        expect.objectContaining({
          preferences: { lastWorkflow: "code" },
          type: "app.updateUiPreferences"
        })
      )
    );
  });

  it("keeps default chrome when restored UI preferences are incomplete", async () => {
    renderApp(
      createWorkflowBridge({
        "app.getUiPreferences": () => ({})
      })
    );

    expect(await screen.findByRole("button", { name: "Minimize panel" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Overview workflow panel" })).toBeInTheDocument();
  });

  it("reacts to Figma relaunch runtime events with contextual workflow copy", async () => {
    renderApp(createWorkflowBridge());

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: {
            pluginMessage: {
              command: "syncFigOps",
              kind: "figops-runtime-event",
              parameters: { "work-item": "UX-42" },
              type: "app.relaunch"
            }
          }
        })
      );
    });

    expect(await screen.findByRole("status", { name: "Runtime context" })).toHaveTextContent(
      "Opened from Sync FigOps for UX-42"
    );
  });
});
