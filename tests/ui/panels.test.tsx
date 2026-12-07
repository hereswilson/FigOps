import { readFileSync } from "node:fs";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "jest-axe";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { App } from "@app/index";
import { createFigOpsQueryClient } from "@app/queryClient";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { CodeGenerationPanel } from "@modules/code-generation";
import { ImplementationIntakePanel } from "@modules/implementation-intake";
import { createDefaultSettings, SettingsPanel } from "@modules/settings-management";
import { azureDevOpsCredentialFieldSpecs } from "@modules/settings-management/UI/SettingsCredentialFieldSpecs";
import {
  canStartSettingsOperation,
  settingsPanelOperationState,
  setupStepIndexAfterDiagnosticsRun
} from "@modules/settings-management/UI/SettingsPanelController";
import { TaskPanel } from "@modules/task-management";
import { VisualQaPanel } from "@modules/visual-qa";

const bridge: PluginBridgeClient = {
  send: vi.fn(),
  publish: vi.fn()
};

const codegenFrameworkLabels = [
  "MudBlazor",
  "Radzen",
  "Plain Razor",
  "React JSX",
  "MUI",
  "Ant Design",
  "shadcn/Radix",
  "Vue SFC",
  "Angular",
  "Web Components / Lit",
  "Svelte",
  "React Native",
  "Flutter",
  ".NET MAUI",
  "Ionic",
  "Solid JSX",
  "Qwik",
  "Astro",
  "Tailwind HTML",
  "HTML/CSS",
  "Storybook",
  "CSS Modules",
  "Sass/SCSS",
  "Styled Components",
  "Email HTML",
  "Style Dictionary",
  "Component Map Schema"
];

const createSettingsBridge = (providerSelectionConfigured = true): PluginBridgeClient => ({
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "settings.getSettingsPanelReadModel") {
      const settings = { ...createDefaultSettings(), providerSelectionConfigured };
      return {
        settings,
        componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
        credentialSections: [
          { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
        ]
      } as TResponse;
    }

    if (message.type === "settings.validateCredentials") {
      return {
        valid: true,
        errors: [],
        warnings: ["Use least-privilege tokens."]
      } as TResponse;
    }

    if (message.type === "settings.saveSettings") {
      return message.settings as TResponse;
    }

    if (message.type === "settings.clearCredentials") {
      return { ...createDefaultSettings(), credentials: {} } as TResponse;
    }

    return {} as TResponse;
  }) as unknown as PluginBridgeClient["send"],
  publish: vi.fn()
});

const renderWithQueryClient = (ui: ReactNode) =>
  render(
    <QueryClientProvider client={createFigOpsQueryClient()}>{ui}</QueryClientProvider>
  );

describe("UI panels", () => {
  it("keeps settings helper contracts aligned with accessible panel controls", () => {
    const busyState = settingsPanelOperationState({
      clearCredentialsPending: false,
      diagnosticsRunning: true,
      saveMutationPending: false,
      settingsHydrating: false,
      settingsSaving: false
    });

    expect(canStartSettingsOperation(busyState)).toBe(false);
    expect(setupStepIndexAfterDiagnosticsRun()).toBe(2);
    expect(azureDevOpsCredentialFieldSpecs.find((field) => field.key === "pat")).toMatchObject({
      inputType: "password",
      label: "ADO PAT"
    });
  });

  it("has no automated accessibility violations in the default app workflow", async () => {
    const { container } = render(<App bridge={createSettingsBridge()} />);
    const results = await axe(container);

    expect(results.violations).toHaveLength(0);
  });

  it("presents the plugin workflow as one guided navigation with keyboard activation", async () => {
    render(<App bridge={createSettingsBridge()} />);

    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    const workflow = screen.getByRole("navigation", { name: "Handoff workflow" });
    const workflowMenu = within(workflow).getByTestId("workflow-stage-menu");
    expect(within(workflow).getByText("Step 1 of 9")).toBeInTheDocument();
    expect(within(workflow).getByRole("heading", { name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Overview workflow panel" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Task Management" })).not.toBeInTheDocument();

    fireEvent.click(within(workflowMenu).getByText("Steps"));
    const connectStep = within(workflowMenu).getByRole("button", { name: "Connect" });
    expect(within(workflowMenu).getByRole("button", { name: "Overview" }))
      .toHaveAttribute("aria-current", "step");

    connectStep.focus();
    fireEvent.click(connectStep);
    expect(within(workflowMenu).getByText("Steps")).toHaveFocus();
    expect(screen.getByRole("region", { name: "Connect workflow panel" })).toBeInTheDocument();
    expect(within(workflow).getByText("Step 2 of 9")).toBeInTheDocument();

    fireEvent.click(within(workflowMenu).getByText("Steps"));
    expect(within(workflowMenu).getByRole("button", { name: "Connect" }))
      .toHaveAttribute("aria-current", "step");
    const tasksStep = within(workflowMenu).getByRole("button", { name: "Link" });
    tasksStep.focus();
    fireEvent.click(tasksStep);
    expect(within(workflowMenu).getByText("Steps")).toHaveFocus();
    expect(screen.getByRole("region", { name: "Link workflow panel" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Linked task" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Connect providers" })).not.toBeInTheDocument();

    fireEvent.click(within(workflowMenu).getByText("Steps"));
    expect(within(workflowMenu).getByRole("button", { name: "Link" }))
      .toHaveAttribute("aria-current", "step");
    const qaStep = within(workflowMenu).getByRole("button", { name: "Verify" });
    qaStep.focus();
    fireEvent.click(qaStep);
    expect(within(workflowMenu).getByText("Steps")).toHaveFocus();
    expect(screen.getByRole("region", { name: "Verify workflow panel" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Handoff package" })).not.toBeInTheDocument();
  });

  it("opens the task workflow with a relaunch work item prefilled", async () => {
    const bridge = createSettingsBridge();
    const send = vi.mocked(bridge.send);

    render(<App bridge={bridge} />);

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

    expect(await screen.findByRole("region", { name: "Link workflow panel" }))
      .toBeInTheDocument();
    expect(screen.getByLabelText("Ticket ID / Key")).toHaveValue("UX-42");
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "task.getTaskPanelReadModel",
          itemId: "UX-42"
        })
      )
    );
  });

  it("uses Figma theme tokens instead of hard-coded UI colors", () => {
    const css = readFileSync("src/app/styles.css", "utf8");
    const hardCodedColorLines = css
      .split(/\r?\n/)
      .filter((line) => /#[0-9a-f]{3,8}\b/i.test(line))
      .filter((line) => !line.trim().startsWith("--figops-"));

    expect(css).toContain("var(--figma-color-bg,");
    expect(css).toContain("var(--figma-color-text,");
    expect(css).toContain("var(--figma-color-border,");
    expect(css).toContain("var(--figma-color-bg-brand,");
    expect(hardCodedColorLines).toEqual([]);
  });

  it("renders task, codegen, and QA controls", () => {
    renderWithQueryClient(
      <>
        <TaskPanel bridge={bridge} />
        <CodeGenerationPanel bridge={bridge} />
        <ImplementationIntakePanel bridge={bridge} />
        <VisualQaPanel bridge={bridge} />
      </>
    );

    expect(screen.getByText("Linked task")).toBeInTheDocument();
    expect(screen.getByText("Handoff package")).toBeInTheDocument();
    expect(screen.getByText("Component map")).toBeInTheDocument();
    expect(screen.getByText("Verify build")).toBeInTheDocument();
    const frameworkSelect = within(screen.getByText("Handoff package").closest("section") ?? document.body);
    codegenFrameworkLabels.forEach((label) => {
      expect(frameworkSelect.getByRole("option", { name: label })).toBeInTheDocument();
    });
  });

  it("compares implementation intake differences and saves designer decisions", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "implementationIntake.compareImplementation") {
        return {
          sourceId: "ui-source",
          differences: [
            {
              id: "variant-mismatch:design-button:variant",
              kind: "variant-mismatch",
              severity: "review",
              path: "BaseButton.variant",
              message: "BaseButton variant differs: design is Primary, implementation is Secondary."
            }
          ]
        } as TResponse;
      }

      if (message.type === "implementationIntake.approveDesignUpdate") {
        return {
          differenceId: message.differenceId,
          action: message.action
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<ImplementationIntakePanel bridge={testBridge} />);

    fireEvent.click(screen.getByText("Compare build source"));
    fireEvent.change(screen.getByLabelText("Code source type"), {
      target: { value: "storybook" }
    });
    fireEvent.change(screen.getByLabelText("Build source"), {
      target: { value: '<BaseButton variant="Secondary" />' }
    });
    fireEvent.click(screen.getByText("Compare"));

    expect(await screen.findByText(/BaseButton variant differs/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Accept Implementation"));

    expect(await screen.findByRole("status")).toHaveTextContent("Decision saved.");
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "implementationIntake.compareImplementation",
        sourceKind: "storybook"
      })
    );
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "implementationIntake.approveDesignUpdate",
        differenceId: "variant-mismatch:design-button:variant",
        action: "accept-implementation"
      })
    );
  });

  it("groups implementation intake differences by component and severity", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "implementationIntake.compareImplementation") {
        return {
          sourceId: "ui-source",
          differences: [
            {
              id: "token-mismatch:layout-1:fills",
              kind: "token-mismatch",
              severity: "review",
              path: "CheckoutShell.tokens.fills",
              message:
                "CheckoutShell token fills differs: design is #fafaf5, implementation is #ffffff."
            },
            {
              id: "extra-component:impl-helper:DebugPanel",
              kind: "extra-component",
              severity: "info",
              path: "DebugPanel",
              message: "DebugPanel exists in implementation but was not matched to the design."
            },
            {
              id: "state-mismatch:button-1:selected",
              kind: "state-mismatch",
              severity: "review",
              path: "BaseButton.state.selected",
              message: "BaseButton state selected differs: design is true, implementation is false."
            }
          ]
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<ImplementationIntakePanel bridge={testBridge} />);

    fireEvent.click(screen.getByText("Compare build source"));
    fireEvent.change(screen.getByLabelText("Build source"), {
      target: { value: '<BaseButton selected={false} />' }
    });
    fireEvent.click(screen.getByText("Compare"));

    const shellGroup = await screen.findByRole("group", { name: "CheckoutShell review" });
    expect(within(shellGroup).getByText("Review")).toBeInTheDocument();
    expect(within(shellGroup).getByText(/CheckoutShell token fills differs/)).toBeInTheDocument();

    const buttonGroup = screen.getByRole("group", { name: "BaseButton review" });
    expect(within(buttonGroup).getByText(/BaseButton state selected differs/)).toBeInTheDocument();

    const debugGroup = screen.getByRole("group", { name: "DebugPanel info" });
    expect(within(debugGroup).getByText("Info")).toBeInTheDocument();
    expect(within(debugGroup).getByText(/DebugPanel exists/)).toBeInTheDocument();
  });

  it("renders tracked item and PR progress as recognizable status badges", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "task.getTaskPanelReadModel") {
        return {
          item: {
            provider: "azure-devops",
            id: "123",
            key: "US-123",
            title: "Checkout form",
            state: "Ready for QA",
            handoffStatus: "Design handoff ready",
            acceptanceCriteria: {
              format: "html",
              content:
                '<ul><li>Submit button is visible.</li></ul><script>window.evil=true</script><a href="https://example.test/spec">Spec link</a>'
            },
            comments: [],
            pullRequests: [
              {
                id: "442",
                title: "Build checkout form",
                status: "merged",
                commitCount: 3
              }
            ],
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
          },
          developmentFeed: {
            itemId: "123",
            pullRequests: [],
            commits: [],
            branches: []
          },
          acceptanceCriteria: {
            label: "Acceptance Criteria",
            isEmpty: false,
            content: {
              format: "html",
              content:
                '<ul><li>Submit button is visible.</li></ul><script>window.evil=true</script><a href="https://example.test/spec">Spec link</a>'
            }
          },
          developmentStatus: {
            pullRequestBadges: [
              {
                id: "442",
                label: "PR #442",
                statusLabel: "merged",
                ariaLabel: "PR 442 status merged with 3 commits"
              }
            ],
            commitMessages: [],
            branchNames: []
          }
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<TaskPanel bridge={testBridge} />);

    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), { target: { value: "123" } });
    fireEvent.click(screen.getByText("Fetch task"));

    expect(await screen.findByLabelText("Tracked item state Ready for QA")).toHaveTextContent(
      "Ready for QA"
    );
    expect(screen.getByLabelText("Handoff status Design handoff ready")).toHaveTextContent(
      "Design handoff ready"
    );
    expect(screen.getByText("Submit button is visible.")).toBeInTheDocument();
    expect(screen.queryByText("window.evil=true")).not.toBeInTheDocument();
    expect(screen.getByText("Spec link")).toHaveAttribute("href", "https://example.test/spec");
    expect(screen.getByLabelText("PR 442 status merged with 3 commits")).toHaveTextContent(
      "merged"
    );
  });

  it("shows stale provider badges from the task panel read model", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "task.getTaskPanelReadModel") {
        return {
          item: {
            provider: "asana",
            id: "123",
            key: "ASANA-123",
            title: "Checkout form",
            state: "In Progress",
            comments: [],
            pullRequests: [],
            commits: [],
            branches: [],
            links: [],
            capabilities: {
              canReadComments: true,
              canWriteComments: true,
              canReadPullRequests: false,
              canReadCommits: false,
              canReadBranches: false,
              canPushDesignSpec: false,
              canPushHandoffStatus: false
            }
          },
          developmentFeed: {
            itemId: "123",
            pullRequests: [],
            commits: [],
            branches: []
          },
          acceptanceCriteria: {
            label: "Acceptance Criteria",
            isEmpty: true
          },
          developmentStatus: {
            pullRequestBadges: [],
            commitMessages: [],
            branchNames: []
          },
          freshnessBadges: [
            {
              label: "Task data stale",
              tone: "warning",
              message: "Showing last-known task data because Asana could not be reached."
            },
            {
              label: "Source control stale",
              tone: "warning",
              message: "Showing last-known source-control data because GitHub could not be reached."
            }
          ]
        } as TResponse;
      }

      if (message.type === "task.getOutboxReadModel") {
        return {
          entries: [],
          hasQueuedWrites: false,
          openPluginToSyncMessage:
            "Open this Figma file and run the plugin to retry pending sync items."
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<TaskPanel bridge={testBridge} />);
    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), { target: { value: "123" } });
    fireEvent.click(screen.getByText("Fetch task"));

    const status = await screen.findByRole("status", { name: "Provider data freshness" });
    expect(status).toHaveTextContent("Task data stale");
    expect(status).toHaveTextContent("Source control stale");
    expect(status).toHaveTextContent("Open plugin to sync");
  });

  it("shows stale sprint coverage messaging when coverage falls back to last-known data", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "task.getSprintCoverage") {
        return {
          provider: "azure-devops",
          sprintName: "Sprint 12",
          totalItems: 4,
          linkedItems: 2,
          unlinkedItems: 2,
          coveragePercent: 50,
          freshness: {
            isStale: true,
            message: "Showing last-known sprint coverage because Azure DevOps could not be reached.",
            providerUnreachable: true,
            source: "last-known"
          }
        } as TResponse;
      }

      if (message.type === "task.getOutboxReadModel") {
        return {
          entries: [],
          hasQueuedWrites: false,
          openPluginToSyncMessage:
            "Open this Figma file and run the plugin to retry pending sync items."
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<TaskPanel bridge={testBridge} />);
    fireEvent.change(screen.getByLabelText("Sprint"), { target: { value: "Sprint 12" } });
    fireEvent.click(screen.getByText("Coverage"));

    expect(await screen.findByText("50% linked")).toBeInTheDocument();
    expect(screen.getByText(/Showing last-known sprint coverage/)).toHaveTextContent(
      "Open plugin to sync"
    );
  });

  it("surfaces failed local writes with explicit retry and discard controls", async () => {
    const clipboard = {
      writeText: vi.fn(async () => undefined)
    };
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: clipboard
    });
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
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
              nextAttemptAt: "2026-06-04T14:05:00.000Z",
              redactedFieldLabels: [],
              safeDiagnostic:
                '{"id":"outbox-1","operation":"task.addComment","fieldPaths":["markdownMessage"],"redactedFieldPaths":[]}'
            }
          ],
          hasQueuedWrites: true,
          openPluginToSyncMessage:
            "Open this Figma file and run the plugin to retry pending sync items."
        } as TResponse;
      }

      if (message.type === "task.replayQueuedWrite") {
        return { id: message.entryId, status: "succeeded" } as TResponse;
      }

      if (message.type === "task.discardQueuedWrite") {
        return { id: message.entryId, status: "discarded" } as TResponse;
      }

      return {
        item: null,
        developmentFeed: null,
        acceptanceCriteria: {
          label: "Acceptance Criteria",
          isEmpty: true
        },
        developmentStatus: {
          pullRequestBadges: [],
          commitMessages: [],
          branchNames: []
        }
      } as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<TaskPanel bridge={testBridge} />);

    const queue = await screen.findByRole("region", { name: "Pending sync" });
    expect(queue).toHaveTextContent("Open this Figma file and run the plugin");
    expect(within(queue).getByText("Comment on UX-12")).toBeInTheDocument();
    expect(within(queue).getByText("Provider unavailable.")).toBeInTheDocument();

    fireEvent.click(within(queue).getByRole("button", { name: "Copy safe diagnostics outbox-1" }));
    await waitFor(() =>
      expect(clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining('"operation":"task.addComment"')
      )
    );
    expect(screen.getByRole("status", { name: "Task panel feedback" }))
      .toHaveTextContent("Safe diagnostics copied.");

    fireEvent.click(within(queue).getByRole("button", { name: "Retry pending sync outbox-1" }));
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ type: "task.replayQueuedWrite", entryId: "outbox-1" })
      )
    );
    expect(screen.getByRole("status", { name: "Task panel feedback" }))
      .toHaveTextContent("Pending Sync item synced.");

    fireEvent.click(within(queue).getByRole("button", { name: "Discard pending sync outbox-1" }));
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ type: "task.discardQueuedWrite", entryId: "outbox-1" })
      )
    );
  });

  it("shows a local audit timeline with copy-safe event diagnostics", async () => {
    const clipboard = {
      writeText: vi.fn(async () => undefined)
    };
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: clipboard
    });
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "task.getLocalAuditTimeline") {
        return {
          fileKey: "file-A",
          hasEntries: true,
          entries: [
            {
              kind: "comment",
              kindLabel: "Comment",
              tone: "info",
              occurredAt: "2026-06-04T16:00:00.000Z",
              summary: "Comment recorded.",
              itemId: "UX-42",
              correlationId: "corr-1",
              metadata: {
                provider: "azure-devops",
                token: "[redacted]"
              },
              safeDiagnostic:
                '{"kind":"comment","itemId":"UX-42","correlationId":"corr-1","metadata":{"provider":"azure-devops","token":"[redacted]"}}'
            }
          ]
        } as TResponse;
      }

      if (message.type === "task.getOutboxReadModel") {
        return {
          entries: [],
          hasQueuedWrites: false,
          openPluginToSyncMessage:
            "Open this Figma file and run the plugin to retry pending sync items."
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<TaskPanel bridge={testBridge} />);

    const timeline = await screen.findByRole("region", { name: "Local audit timeline" });
    expect(timeline).toHaveTextContent("Comment recorded.");
    expect(timeline).toHaveTextContent("UX-42");
    expect(timeline).not.toHaveTextContent("raw-token");

    fireEvent.click(within(timeline).getByRole("button", { name: "Copy audit diagnostics corr-1" }));

    await waitFor(() =>
      expect(clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining('"token":"[redacted]"')
      )
    );
  });

  it("shows iframe diagnostics and lets the ghost overlay be positioned", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "visualQa.loadTarget") {
        throw new Error("Frame refused.");
      }

      if (message.type === "visualQa.captureOverlay") {
        return {
          imageDataUrl: "data:image/png;base64,abc",
          opacity: 0.5,
          position: { x: 0, y: 0 }
        } as TResponse;
      }

      if (message.type === "visualQa.setOverlayPosition") {
        return {
          imageDataUrl: "data:image/png;base64,abc",
          opacity: 0.5,
          position: message.position
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<VisualQaPanel bridge={testBridge} />);

    expect(screen.getByTitle("Staging preview")).toHaveAttribute(
      "sandbox",
      "allow-forms allow-modals allow-popups allow-scripts"
    );

    fireEvent.click(screen.getByRole("button", { name: "Load preview" }));
    expect(await screen.findByRole("alert", { name: "Visual QA feedback" }))
      .toHaveTextContent(/Check CSP frame-ancestors/);

    fireEvent.click(screen.getByRole("button", { name: "Capture ghost overlay" }));
    const ghost = await screen.findByAltText("Figma ghost overlay");
    fireEvent.mouseDown(ghost, { clientX: 10, clientY: 10 });
    fireEvent.mouseMove(ghost, { clientX: 35, clientY: 16 });
    fireEvent.mouseUp(ghost);

    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "visualQa.setOverlayPosition",
          position: { x: 25, y: 6 }
        })
      )
    );

    fireEvent.keyDown(screen.getByRole("button", { name: "Move Figma ghost overlay" }), {
      key: "ArrowRight"
    });
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "visualQa.setOverlayPosition",
          position: { x: 26, y: 6 }
        })
      )
    );
  });

  it("does not preview unapproved Visual QA URLs before Load succeeds", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "visualQa.captureOverlay") {
        return {
          opacity: 0.5,
          position: { x: 0, y: 0 }
        } as TResponse;
      }

      if (message.type === "visualQa.loadTarget") {
        return {
          url: message.url,
          loadedAt: "2026-06-05T12:00:00.000Z"
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<VisualQaPanel bridge={testBridge} />);

    const frame = screen.getByTitle("Staging preview");
    expect(frame).toHaveAttribute("src", "http://localhost:5000");

    fireEvent.change(screen.getByLabelText("Staging URL"), {
      target: { value: "javascript:alert(1)" }
    });
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(frame).toHaveAttribute("src", "http://localhost:5000");
    expect(send).not.toHaveBeenCalledWith(
      expect.objectContaining({
        type: "visualQa.loadTarget",
        url: "javascript:alert(1)"
      })
    );

    fireEvent.change(screen.getByLabelText("Staging URL"), {
      target: { value: "https://staging.example.test/checkout" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Load preview" }));

    await waitFor(() =>
      expect(frame).toHaveAttribute("src", "https://staging.example.test/checkout")
    );
  });

  it("clears component map suggestions when implementation source changes", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "implementationIntake.getComponentWorkbench") {
        return {
          workbench: {
            suggestions: [
              {
                figmaComponentName: "Button",
                suggestedTargetComponentName: "PrimaryButton",
                confidence: 0.92,
                reason: "Names and props match."
              }
            ]
          },
          playground: [],
          responsivePackage: {
            packageName: "Checkout responsive handoff",
            frames: [],
            missingBreakpoints: []
          }
        } as TResponse;
      }

      return { sourceId: "ui-source", differences: [] } as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<ImplementationIntakePanel bridge={testBridge} />);

    fireEvent.click(screen.getByText("Compare build source"));
    fireEvent.change(screen.getByLabelText("Build source"), {
      target: { value: '<Button variant="primary" />' }
    });
    fireEvent.click(screen.getByRole("button", { name: "Build Component Map" }));
    expect(await screen.findByRole("region", { name: "Component map suggestions" }))
      .toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Build source"), {
      target: { value: '<Card title="Checkout" />' }
    });

    expect(screen.queryByRole("region", { name: "Component map suggestions" }))
      .not.toBeInTheDocument();
  });

  it("saves and clears settings through the bridge", async () => {
    const testBridge = createSettingsBridge();
    const send = vi.mocked(testBridge.send);

    renderWithQueryClient(<SettingsPanel bridge={testBridge} />);

    fireEvent.change(await screen.findByLabelText("Issue Tracker"), {
      target: { value: "azure-devops-server" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.change(screen.getByLabelText("ADO Server URL"), {
      target: { value: "https://ado.company.test/tfs" }
    });
    fireEvent.change(screen.getByLabelText("ADO Collection"), {
      target: { value: "DefaultCollection" }
    });
    fireEvent.change(screen.getByLabelText("ADO Server Project"), {
      target: { value: "Web" }
    });
    fireEvent.change(screen.getByLabelText("ADO Server PAT"), {
      target: { value: "secret" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText(/Settings saved/)).toBeInTheDocument();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "settings.saveSettings",
        settings: expect.objectContaining({
          activeProvider: "azure-devops-server",
          activeIssueTracker: "azure-devops-server",
          credentials: expect.objectContaining({
            azureDevOpsServer: expect.objectContaining({
              serverUrl: "https://ado.company.test/tfs",
              collection: "DefaultCollection",
              project: "Web",
              pat: "secret"
            })
          })
        })
      })
    );

    fireEvent.click(screen.getByText("Clear"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm clear stored credentials" }));
    expect(await screen.findByText("Credentials cleared.")).toBeInTheDocument();
  });

  it("progressively discloses credential fields for the active provider", async () => {
    renderWithQueryClient(<SettingsPanel bridge={createSettingsBridge(false)} />);

    await screen.findByLabelText("Issue Tracker");
    expect(screen.getByLabelText("Source Control")).toHaveValue("");
    expect(screen.queryByLabelText("ADO Organization")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Issue Tracker"), {
      target: { value: "azure-devops" }
    });
    expect(screen.getByLabelText("Source Control")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Source Control"), { target: { value: "none" } });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    expect(screen.getByLabelText("ADO Organization")).toBeInTheDocument();
    expect(screen.queryByLabelText("ADO Server URL")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Jira Cloud Site URL")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous setup step" }));
    fireEvent.change(screen.getByLabelText("Issue Tracker"), {
      target: { value: "jira-cloud" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    expect(screen.getByLabelText("Jira Cloud Site URL")).toBeInTheDocument();
    expect(screen.getByLabelText("Jira Cloud Email")).toBeInTheDocument();
    expect(screen.queryByLabelText("ADO Organization")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Jira Data Center Base URL")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous setup step" }));
    fireEvent.change(screen.getByLabelText("Source Control"), {
      target: { value: "none" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    expect(screen.queryByLabelText("ADO Organization")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous setup step" }));
    fireEvent.change(screen.getByLabelText("Issue Tracker"), {
      target: { value: "azure-devops-server" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    expect(screen.getByLabelText("ADO Server URL")).toBeInTheDocument();
    expect(screen.getByLabelText("ADO Collection")).toBeInTheDocument();
    expect(screen.queryByLabelText("Jira Cloud API Token")).not.toBeInTheDocument();
  });

  it("explains enterprise source-control host setup with examples and manifest caveats", async () => {
    renderWithQueryClient(<SettingsPanel bridge={createSettingsBridge()} />);

    fireEvent.change(await screen.findByLabelText("Source Control"), {
      target: { value: "github-enterprise-server" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    expect(screen.getByLabelText("GitHub Enterprise Server Base URL")).toHaveAttribute(
      "placeholder",
      "https://github.company.test/api/v3"
    );
    const githubCredentials = screen.getByRole("region", {
      name: "GitHub Enterprise Server credentials"
    });
    expect(within(githubCredentials).getByLabelText("Repository / Board")).toHaveAttribute(
      "placeholder",
      "figops/app"
    );
    expect(within(githubCredentials).getByText(/Manifest required/)).toHaveTextContent(
      "https://github.company.test"
    );
    expect(
      within(githubCredentials).getByText(/plugin UI cannot change this after import/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous setup step" }));
    fireEvent.change(screen.getByLabelText("Source Control"), {
      target: { value: "gitlab-self-managed" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    expect(screen.getByLabelText("GitLab Self-Managed Base URL")).toHaveAttribute(
      "placeholder",
      "https://gitlab.company.test"
    );
    const gitlabCredentials = screen.getByRole("region", {
      name: "GitLab Self-Managed credentials"
    });
    expect(within(gitlabCredentials).getByLabelText("Repository / Board")).toHaveAttribute(
      "placeholder",
      "figops/app or 12345"
    );
    expect(within(gitlabCredentials).getByText(/Manifest required/)).toHaveTextContent(
      "https://gitlab.company.test"
    );
  });

  it("shows setup examples for implemented and scaffolded generic platforms", async () => {
    renderWithQueryClient(<SettingsPanel bridge={createSettingsBridge()} />);

    fireEvent.change(await screen.findByLabelText("Issue Tracker"), {
      target: { value: "linear" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    expect(screen.getByText(/Example: base URL not required, repository team-key/))
      .toBeInTheDocument();
    expect(screen.getByText(/Issue reads, sprint coverage by cycle name, and comment writes/))
      .toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous setup step" }));
    fireEvent.change(screen.getByLabelText("Source Control"), {
      target: { value: "bitbucket-data-center" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));

    expect(screen.getByLabelText("Bitbucket Data Center Base URL")).toHaveAttribute(
      "placeholder",
      "https://bitbucket.company.test"
    );
    const bitbucketCredentials = screen.getByRole("region", {
      name: "Bitbucket Data Center credentials"
    });
    expect(within(bitbucketCredentials).getByLabelText("Repository / Board")).toHaveAttribute(
      "placeholder",
      "project/repository"
    );
    expect(within(bitbucketCredentials).getByText(/Manifest required/)).toHaveTextContent(
      "https://bitbucket.company.test"
    );
  });

  it("renders a step-by-step setup wizard for enterprise provider configuration", async () => {
    renderWithQueryClient(<SettingsPanel bridge={createSettingsBridge(false)} />);

    const wizard = await screen.findByRole("region", { name: "Setup wizard" });
    expect(within(wizard).getByRole("heading", { name: "Setup wizard" }))
      .toBeInTheDocument();
    expect(within(wizard).getByRole("listitem", { name: /1 Choose providers needs attention/ }))
      .toBeInTheDocument();
    expect(within(wizard).getByRole("listitem", { name: /2 Add credentials needs attention/ }))
      .toBeInTheDocument();
    expect(within(wizard).getByRole("listitem", { name: /3 Run diagnostics pending/ }))
      .toBeInTheDocument();
    expect(within(wizard).getByRole("listitem", { name: /4 Save settings pending/ }))
      .toBeInTheDocument();
    expect(within(wizard).getByRole("button", { name: "Next setup step" }))
      .toBeInTheDocument();
  });

  it("runs connection diagnostics and shows capability status in settings", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "settings.getSettingsPanelReadModel") {
        const settings = {
          ...createDefaultSettings(),
          providerSelectionConfigured: true,
          activeIssueTracker: "github-enterprise-server" as const,
          activeSourceControl: "none" as const,
          credentials: {
            platformProfiles: {
              "github-enterprise-server": {
                baseUrl: "https://github.company.test/api/v3",
                repository: "figops/app"
              }
            }
          }
        };
        return {
          settings,
          componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
          credentialSections: [
            {
              kind: "generic-platform",
              provider: "github-enterprise-server",
              role: "issueTracker"
            }
          ]
        } as TResponse;
      }

      if (message.type === "settings.runConnectionDiagnostics") {
        return {
          provider: "github-enterprise-server",
          providerLabel: "GitHub Enterprise Server",
          ready: false,
          checks: [
            {
              code: "settings.diagnostics.manifest_domain_missing",
              label: "Manifest domain",
              severity: "error",
              message: "GitHub Enterprise Server is configured for https://github.company.test.",
              fix: "Add https://github.company.test to networkAccess.allowedDomains before importing the plugin manifest."
            }
          ],
          capabilities: [
            {
              capability: "canReadItems",
              implemented: true,
              permitted: true,
              status: "available"
            },
            {
              capability: "canLinkBranches",
              implemented: true,
              permitted: false,
              status: "permission-denied"
            }
          ]
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<SettingsPanel bridge={testBridge} />);
    await screen.findByLabelText("Issue Tracker");
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(await screen.findByRole("button", { name: "Run diagnostics" }));

    const diagnostics = await screen.findByRole("region", { name: "Connection diagnostics" });
    expect(diagnostics).toHaveTextContent("GitHub Enterprise Server");
    expect(within(diagnostics).getByText("Manifest domain")).toBeInTheDocument();
    expect(within(diagnostics).getByText(/networkAccess.allowedDomains/)).toBeInTheDocument();
    expect(within(diagnostics).getByRole("row", { name: /Read items available/ }))
      .toBeInTheDocument();
    expect(within(diagnostics).getByRole("row", { name: /Link branches permission denied/ }))
      .toBeInTheDocument();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "settings.runConnectionDiagnostics" })
    );
  });

  it("runs source-control diagnostics and shows a capability matrix", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "settings.getSettingsPanelReadModel") {
        const settings = {
          ...createDefaultSettings(),
          providerSelectionConfigured: true,
          activeIssueTracker: "asana" as const,
          activeSourceControl: "github" as const,
          credentials: {
            platformProfiles: {
              asana: {
                repository: "project-1",
                token: "asana-token"
              },
              github: {
                repository: "figops/app",
                token: "github-token"
              }
            }
          }
        };
        return {
          settings,
          componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
          credentialSections: [
            { kind: "generic-platform", provider: "asana", role: "issueTracker" },
            { kind: "generic-platform", provider: "github", role: "sourceControl" }
          ]
        } as TResponse;
      }

      if (message.type === "settings.runConnectionDiagnostics") {
        return {
          provider: "github",
          providerLabel: "GitHub",
          providerDiagnostics: {
            provider: "github",
            probeMode: "plugin-deep",
            pluginChecks: ["Read repository permissions using the GitHub repository endpoint."],
            requiredScopes: ["repo read", "issues read", "pull requests read"],
            backendAssistedChecks: ["Safe write probes and org policy checks need backend support."]
          },
          ready: false,
          checks: [],
          capabilities: [
            {
              capability: "canReadBranches",
              implemented: true,
              permitted: true,
              status: "available"
            },
            {
              capability: "canLinkBranches",
              implemented: true,
              permitted: false,
              status: "permission-denied"
            }
          ]
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<SettingsPanel bridge={testBridge} />);
    await screen.findByLabelText("Issue Tracker");
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.change(await screen.findByLabelText("Diagnostic Target"), {
      target: { value: "sourceControl" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Run diagnostics" }));

    const diagnostics = await screen.findByRole("region", { name: "Connection diagnostics" });
    expect(diagnostics).toHaveTextContent("GitHub");
    const details = within(diagnostics).getByTestId("provider-diagnostic-details");
    expect(details).not.toHaveAttribute("open");
    fireEvent.click(within(details).getByText("Provider diagnostic details"));
    expect(within(details).getByText("Plugin-deep probe")).toBeInTheDocument();
    expect(within(details).getByText("repo read")).toBeInTheDocument();
    expect(within(details).getByText("Safe write probes and org policy checks need backend support."))
      .toBeInTheDocument();
    expect(within(diagnostics).getByText("Capability matrix")).toBeInTheDocument();
    expect(within(diagnostics).getByRole("row", { name: /Read branches available/ }))
      .toBeInTheDocument();
    expect(within(diagnostics).getByRole("row", { name: /Link branches permission denied/ }))
      .toBeInTheDocument();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "settings.runConnectionDiagnostics",
        target: "sourceControl"
      })
    );
  });

  it("reports invalid component dictionary JSON before saving settings", async () => {
    const testBridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "settings.getSettingsPanelReadModel") {
          const settings = { ...createDefaultSettings(), providerSelectionConfigured: true };
          return {
            settings,
            componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
            credentialSections: [
              { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
            ]
          } as TResponse;
        }

        return {} as TResponse;
      }) as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(<SettingsPanel bridge={testBridge} />);
    await screen.findByLabelText("Issue Tracker");
    const advancedDetails = screen.getByTestId("settings-advanced-details");
    fireEvent.click(within(advancedDetails).getByText("Advanced setup details"));
    fireEvent.change(await screen.findByLabelText("Component Dictionary Map"), {
      target: { value: "not-json" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Component dictionary map must be valid JSON.");
    expect(testBridge.send).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "settings.validateCredentials" })
    );
  });

  it("deduplicates active settings reads through TanStack Query", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "settings.getSettingsPanelReadModel") {
        const settings = createDefaultSettings();
        return {
          settings,
          componentMapJson: JSON.stringify(settings.componentMap.entries, null, 2),
          credentialSections: [
            { kind: "azure-devops", provider: "azure-devops", role: "issueTracker" }
          ]
        } as TResponse;
      }

      return {} as TResponse;
    });
    const testBridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderWithQueryClient(
      <>
        <SettingsPanel bridge={testBridge} />
        <SettingsPanel bridge={testBridge} />
      </>
    );

    expect(await screen.findAllByLabelText("Issue Tracker")).toHaveLength(2);
    await waitFor(() =>
      expect(
        send.mock.calls.filter(([message]) => message.type === "settings.getSettingsPanelReadModel")
      )
        .toHaveLength(1)
    );
  });

  it("lets settings choose Vue as the default codegen framework", async () => {
    const testBridge = createSettingsBridge();
    const send = vi.mocked(testBridge.send);

    renderWithQueryClient(<SettingsPanel bridge={testBridge} />);

    fireEvent.change(await screen.findByLabelText("Default Codegen Framework"), {
      target: { value: "vue" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Next setup step" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByText(/Settings saved/);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "settings.saveSettings",
        settings: expect.objectContaining({
          defaultFramework: "vue"
        })
      })
    );
  });
});
