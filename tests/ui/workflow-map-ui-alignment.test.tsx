import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

const createBridge = (): PluginBridgeClient => {
  const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "app.getUiPreferences") {
      return { lastWorkflow: "home", sizePreset: "standard" } as TResponse;
    }

    if (message.type === "app.updateUiPreferences") {
      return { lastWorkflow: "home", sizePreset: "standard", ...message.preferences } as TResponse;
    }

    if (message.type === "app.resizePluginUi") {
      return true as TResponse;
    }

    if (message.type === "task.getOutboxReadModel") {
      return {
        entries: [
          {
            id: "queued-1",
            operationLabel: "Comment on UX-12",
            status: "failed",
            statusLabel: "failed",
            attemptLabel: "1 of 3 attempts",
            canRetry: true,
            canDiscard: true,
            lastError: "Provider unavailable.",
            redactedFieldLabels: [],
            safeDiagnostic: "{\"id\":\"queued-1\",\"operation\":\"task.addComment\"}"
          }
        ],
        hasQueuedWrites: true,
        openPluginToSyncMessage:
          "Open this Figma file and run the plugin to retry pending sync items."
      } as TResponse;
    }

    if (message.type === "codegen.getSelectionSnapshot") {
      return { selectedNodeIds: [], nodes: [] } as TResponse;
    }

    if (message.type === "task.getLinkedTask") {
      return null as TResponse;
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
      return { fileKey: "current-file", entries: [], hasEntries: false } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"];

  return { send, publish: vi.fn() };
};

describe("workflow map UI alignment", () => {
  it("keeps every visible workflow step and panel aligned with the audited workflow map", () => {
    renderApp(createBridge());

    const workflowNavigation = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflowNavigation).getByTestId("workflow-stage-menu");

    expect(within(workflowNavigation).getByText("Step 1 of 9")).toBeInTheDocument();
    expect(workflowNavigation).not.toHaveTextContent(workflowMap.workflows[0].description);
    expect(workflowNavigation).not.toHaveTextContent("Suggested action");

    workflowMap.workflows.forEach((workflow) => {
      fireEvent.click(within(workflowMenu).getByText("Steps"));
      fireEvent.click(
        within(workflowMenu).getByRole("button", { name: workflow.stepLabel })
      );

      expect(
        screen.getByRole("region", { name: `${workflow.panelLabel} workflow panel` })
      ).toBeInTheDocument();
      expect(workflowNavigation).not.toHaveTextContent(workflow.description);
    });
  });

  it("keeps detailed orientation discoverable without making the default chrome verbose", () => {
    renderApp(createBridge());

    const workflowNavigation = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflowNavigation).getByTestId("workflow-stage-menu");

    workflowMap.workflows.forEach((workflow) => {
      fireEvent.click(within(workflowMenu).getByText("Steps"));
      fireEvent.click(
        within(workflowMenu).getByRole("button", { name: workflow.stepLabel })
      );

      const stepDetails = within(workflowNavigation).getByTestId("workflow-orientation-details");
      expect(within(stepDetails).getByText("Help for this step")).toBeVisible();
      if (stepDetails.hasAttribute("open")) {
        fireEvent.click(within(stepDetails).getByText("Help for this step"));
      }
      expect(workflowNavigation).not.toHaveTextContent("How you got here");
      expect(workflowNavigation).not.toHaveTextContent("What this does");

      fireEvent.click(within(stepDetails).getByText("Help for this step"));

      expect(within(stepDetails).getByText("Goal")).toBeVisible();
      expect(within(stepDetails).getByText(workflow.description)).toBeVisible();
      expect(within(stepDetails).getByText("Where you are")).toBeVisible();
      expect(within(stepDetails).getByText(workflow.screenQuestions.whereAmI)).toBeVisible();
      expect(within(stepDetails).getByText("Next")).toBeVisible();
      expect(within(stepDetails).getByText(workflow.screenQuestions.whatDoIClickNext)).toBeVisible();
      expect(within(stepDetails).getByText("How you got here")).toBeVisible();
      expect(within(stepDetails).getByText(workflow.screenQuestions.howDidIGetHere)).toBeVisible();
      expect(within(stepDetails).getByText("What this does")).toBeVisible();
      expect(within(stepDetails).getByText(workflow.screenQuestions.whatDoesThisDo)).toBeVisible();
    });
  });

  it("keeps audited next actions out of the UI as duplicate global buttons", () => {
    renderApp(createBridge());

    const workflowNavigation = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflowNavigation).getByTestId("workflow-stage-menu");
    expect(screen.queryByRole("contentinfo", { name: "Workflow actions" }))
      .not.toBeInTheDocument();

    workflowMap.workflows.forEach((workflow) => {
      fireEvent.click(within(workflowMenu).getByText("Steps"));
      fireEvent.click(
        within(workflowMenu).getByRole("button", { name: workflow.stepLabel })
      );

      expect(screen.queryByRole("button", { name: workflow.nextAction.label }))
        .not.toBeInTheDocument();
    });
  });

  it("renders the audited primary action as the active panel CTA", async () => {
    renderApp(createBridge());

    const workflowNavigation = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflowNavigation).getByTestId("workflow-stage-menu");

    for (const workflow of workflowMap.workflows) {
      const primaryAction = workflow.userActions.find((action) => action.isPrimary);
      expect(primaryAction, `${workflow.id} primary action`).toBeDefined();

      fireEvent.click(within(workflowMenu).getByText("Steps"));
      fireEvent.click(
        within(workflowMenu).getByRole("button", { name: workflow.stepLabel })
      );

      const panel = screen.getByRole("region", { name: `${workflow.panelLabel} workflow panel` });
      await waitFor(() => {
        const primaryLabel = primaryAction?.label ?? "";
        const primaryName = new RegExp(`^${escapeRegExp(primaryLabel)}\\b`);
        const primaryButton =
          within(panel).queryByRole("button", { name: primaryAction?.label }) ??
          within(panel).queryByRole("button", { name: primaryName });
        const primaryText = within(panel).queryByText(primaryLabel);

        expect(
          Boolean(primaryButton) || Boolean(primaryText),
          `${workflow.id} renders or queues primary CTA ${primaryAction?.label}`
        ).toBe(true);
      });
    }
  });

  it("styles every audited primary action as the dominant panel CTA", async () => {
    renderApp(createBridge());

    const workflowNavigation = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflowNavigation).getByTestId("workflow-stage-menu");

    for (const workflow of workflowMap.workflows) {
      const primaryAction = workflow.userActions.find((action) => action.isPrimary);
      expect(primaryAction, `${workflow.id} primary action`).toBeDefined();

      fireEvent.click(within(workflowMenu).getByText("Steps"));
      fireEvent.click(
        within(workflowMenu).getByRole("button", { name: workflow.stepLabel })
      );

      const panel = screen.getByRole("region", { name: `${workflow.panelLabel} workflow panel` });
      if (workflow.id === "settings") {
        await revealSettingsDiagnosticsAction(panel);
      }

      await waitFor(() => {
        const primaryButton =
          workflow.id === "home"
            ? findHomePrimaryButton(panel)
            : findWorkflowPrimaryButton(panel, primaryAction?.label ?? "");

        expect(
          primaryButton,
          `${workflow.id} primary CTA ${primaryAction?.label} should be visible`
        ).not.toBeNull();
        expect(primaryButton).toHaveClass("button-primary");
        expect(primaryButton?.querySelector("svg")).not.toBeNull();
      });
    }
  });

  it("keeps Map focused on component mapping before optional build-source comparison", async () => {
    renderApp(createBridge());

    const workflowNavigation = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflowNavigation).getByTestId("workflow-stage-menu");

    fireEvent.click(within(workflowMenu).getByText("Steps"));
    fireEvent.click(within(workflowMenu).getByRole("button", { name: "Map" }));

    const panel = screen.getByRole("region", { name: "Map workflow panel" });
    const primaryAction = within(panel).getByRole("button", { name: "Build Component Map" });
    const comparisonDetails = within(panel).getByTestId(
      "implementation-source-comparison-details"
    );

    expect(primaryAction).toHaveClass("button-primary");
    expect(panel.textContent?.indexOf("Build Component Map"))
      .toBeLessThan(panel.textContent?.indexOf("Compare build source") ?? Infinity);
    expect(comparisonDetails).not.toHaveAttribute("open");
    expect(within(comparisonDetails).queryByLabelText("Build source"))
      .not.toBeInTheDocument();

    fireEvent.click(within(comparisonDetails).getByText("Compare build source"));

    expect(within(comparisonDetails).getByLabelText("Build source"))
      .toBeInTheDocument();
    expect(within(comparisonDetails).getByRole("button", { name: "Compare" }))
      .toBeInTheDocument();
  });
});

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const findWorkflowPrimaryButton = (
  panel: HTMLElement,
  primaryLabel: string
): HTMLButtonElement | null => {
  const primaryName = new RegExp(`^${escapeRegExp(primaryLabel)}\\b`);

  return (
    within(panel).queryByRole("button", { name: primaryLabel }) ??
    within(panel).queryByRole("button", { name: primaryName }) ??
    null
  );
};

const findHomePrimaryButton = (panel: HTMLElement): HTMLButtonElement | null =>
  within(panel).queryByRole("button", {
    name: /^(Connect providers|Link selected frame|Prepare handoff|Sync pending work)\b/
  });

const revealSettingsDiagnosticsAction = async (panel: HTMLElement): Promise<void> => {
  await waitFor(() => {
    expect(within(panel).getByLabelText("Issue Tracker")).toBeInTheDocument();
  });

  for (let step = 0; step < 3; step += 1) {
    if (findWorkflowPrimaryButton(panel, "Run diagnostics")) {
      return;
    }

    const nextStep = within(panel).getByRole("button", { name: "Next setup step" });
    await waitFor(() => expect(nextStep).toBeEnabled());
    fireEvent.click(nextStep);
  }
};
