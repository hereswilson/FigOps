import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "@app/index";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { createDefaultSettings } from "@modules/settings-management";

describe("UI visual state regression", () => {
  it("keeps the default plugin shell structure and selected workflow state stable", async () => {
    render(<App bridge={createSettingsBridge()} />);

    const shell = screen.getByRole("main");
    const workflowPanel = await screen.findByRole("region", { name: "Overview workflow panel" });
    const panel = within(workflowPanel).getByRole("heading", { name: "Start handoff" }).closest("section");
    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");

    fireEvent.click(within(workflowMenu).getByText("Steps"));

    expect({
      activePanel: {
        className: panel?.className,
        controls: within(workflowPanel)
          .queryAllByRole("button")
          .map((button) => button.textContent),
        heading: within(workflowPanel).getByRole("heading", { name: "Start handoff" }).textContent,
        workflowPanelClassName: workflowPanel.className
      },
      shell: {
        className: shell.className,
        heading: screen.getByRole("heading", { level: 1 }).textContent,
        subtitleVisible: screen.queryByText("Requirements, code, source status, and QA inside Figma.") !== null
      },
      singleWorkflowNavigation: screen.queryByRole("tablist") === null,
      workflowClassName: workflow.className,
      workflowCurrentStage: {
        descriptionVisible:
          within(workflow).queryByText("Review current-file status and the next useful move.") !==
          null,
        heading: within(workflow).getByRole("heading", { name: "Overview" }).textContent,
        step: within(workflow).getByText("Step 1 of 9").textContent,
        suggestedActionVisible: within(workflow).queryByText("Suggested action") !== null
      },
      workflowVisibleActions: [
        within(workflowMenu).getByText("Steps").textContent
      ],
      workflowSteps: within(workflowMenu).getAllByRole("button").map((step) => ({
        current: step.getAttribute("aria-current"),
        id: step.id,
        label: step.querySelector("strong")?.textContent
      }))
    }).toMatchInlineSnapshot(`
      {
        "activePanel": {
          "className": "panel handoff-home-panel",
          "controls": [
            "Connect providers",
          ],
          "heading": "Start handoff",
          "workflowPanelClassName": "module-stack",
        },
        "shell": {
          "className": "app-shell",
          "heading": "FigOps",
          "subtitleVisible": false,
        },
        "singleWorkflowNavigation": true,
        "workflowClassName": "workflow-guide workflow-guide-compact workflow-command-bar workflow-stepper-stable",
        "workflowCurrentStage": {
          "descriptionVisible": false,
          "heading": "Overview",
          "step": "Step 1 of 9",
          "suggestedActionVisible": false,
        },
        "workflowSteps": [
          {
            "current": "step",
            "id": "overview-workflow-step",
            "label": "Overview",
          },
          {
            "current": null,
            "id": "connect-workflow-step",
            "label": "Connect",
          },
          {
            "current": null,
            "id": "link-task-workflow-step",
            "label": "Link",
          },
          {
            "current": null,
            "id": "prepare-workflow-step",
            "label": "Prepare",
          },
          {
            "current": null,
            "id": "map-workflow-step",
            "label": "Map",
          },
          {
            "current": null,
            "id": "generate-workflow-step",
            "label": "Generate",
          },
          {
            "current": null,
            "id": "sync-workflow-step",
            "label": "Sync",
          },
          {
            "current": null,
            "id": "verify-workflow-step",
            "label": "Verify",
          },
          {
            "current": null,
            "id": "status-workflow-step",
            "label": "Status",
          },
        ],
        "workflowVisibleActions": [
          "Steps",
        ],
      }
    `);
  });
});

const createSettingsBridge = (): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "settings.getSettingsPanelReadModel") {
      const settings = createDefaultSettings();
      return {
        componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
        credentialSections: [
          { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
        ],
        settings
      } as TResponse;
    }

    if (message.type === "settings.validateCredentials") {
      return { errors: [], valid: true, warnings: [] } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"]
});
