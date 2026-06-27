import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { CodeGenerationPanel } from "@modules/code-generation";
import { ImplementationIntakePanel } from "@modules/implementation-intake";
import { TaskPanel } from "@modules/task-management";
import { VisualQaPanel } from "@modules/visual-qa";

const renderPanel = (ui: ReactNode) =>
  render(<QueryClientProvider client={createFigOpsQueryClient()}>{ui}</QueryClientProvider>);

const deferred = <T,>() => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

describe("async action guards", () => {
  it("prevents duplicate handoff analysis requests while codegen is running", async () => {
    const handoff = deferred<any>();
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "codegen.getHandoffPreparation") {
          return handoff.promise as Promise<TResponse>;
        }

        return {} as TResponse;
      }) as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderPanel(<CodeGenerationPanel bridge={bridge} />);
    fireEvent.click(screen.getByRole("button", { name: /Analyze selection/ }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Analyze selection/ })).toBeDisabled()
    );
    expect(screen.getByRole("button", { name: "Generate" })).toBeDisabled();
    expect(screen.getByLabelText("Framework")).toBeDisabled();
  });

  it("prevents duplicate component workbench builds while intake is running", async () => {
    const workbench = deferred<any>();
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "implementationIntake.getComponentWorkbench") {
          return workbench.promise as Promise<TResponse>;
        }

        return { sourceId: "ui-source", differences: [] } as TResponse;
      }) as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderPanel(<ImplementationIntakePanel bridge={bridge} />);
    fireEvent.click(screen.getByText("Compare build source"));
    fireEvent.change(screen.getByLabelText("Build source"), {
      target: { value: '<Button label="Pay now" />' }
    });
    fireEvent.click(screen.getByRole("button", { name: "Build Component Map" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Build Component Map" })).toBeDisabled()
    );
  });

  it("prevents duplicate visual QA load requests while the target is loading", async () => {
    const loadTarget = deferred<any>();
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "visualQa.captureOverlay") {
          return { opacity: 0.5, position: { x: 0, y: 0 } } as TResponse;
        }

        if (message.type === "visualQa.loadTarget") {
          return loadTarget.promise as Promise<TResponse>;
        }

        return {} as TResponse;
      }) as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderPanel(<VisualQaPanel bridge={bridge} />);
    fireEvent.click(screen.getByRole("button", { name: "Load preview" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Load preview" })).toBeDisabled()
    );
    expect(screen.getByLabelText("Staging URL")).toBeDisabled();
  });

  it("locks visual QA target-scoped actions while a staging URL is loading", async () => {
    const loadTarget = deferred<any>();
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "visualQa.captureOverlay") {
          return { opacity: 0.5, position: { x: 0, y: 0 } } as TResponse;
        }

        if (message.type === "visualQa.loadTarget") {
          return loadTarget.promise as Promise<TResponse>;
        }

        return {} as TResponse;
      }) as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderPanel(<VisualQaPanel bridge={bridge} />);
    fireEvent.change(screen.getByLabelText("Baseline note"), {
      target: { value: "Needs another look." }
    });
    fireEvent.click(screen.getByRole("button", { name: "Load preview" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Load preview" })).toBeDisabled()
    );
    expect(screen.getByRole("button", { name: "Log mismatch" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Accept Baseline" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject Baseline" })).toBeDisabled();
  });

  it("reports visual QA log failures locally", async () => {
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "visualQa.captureOverlay") {
          return { opacity: 0.5, position: { x: 0, y: 0 } } as TResponse;
        }

        return {} as TResponse;
      }) as unknown as PluginBridgeClient["send"],
      publish: vi.fn(async () => {
        throw new Error("publish failed");
      })
    };

    renderPanel(<VisualQaPanel bridge={bridge} />);
    fireEvent.click(screen.getByRole("button", { name: "Log mismatch" }));

    expect(await screen.findByRole("alert", { name: "Visual QA feedback" }))
      .toHaveTextContent("Visual mismatch could not be recorded.");
  });

  it("keeps the baseline note stable while a visual QA decision is saving", async () => {
    const approveBaseline = deferred<any>();
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "visualQa.captureOverlay") {
          return { opacity: 0.5, position: { x: 0, y: 0 } } as TResponse;
        }

        if (message.type === "visualQa.approveBaseline") {
          return approveBaseline.promise as Promise<TResponse>;
        }

        if (message.type === "visualQa.getBaselineSummary") {
          return {
            accepted: 1,
            rejected: 0,
            latestStatus: "accepted",
            viewportLabels: ["desktop 1440x900"]
          } as TResponse;
        }

        return {} as TResponse;
      }) as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderPanel(<VisualQaPanel bridge={bridge} />);
    fireEvent.change(screen.getByLabelText("Baseline note"), {
      target: { value: "Looks ready." }
    });
    fireEvent.click(screen.getByRole("button", { name: "Accept Baseline" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Accept Baseline" })).toBeDisabled()
    );
    expect(screen.getByLabelText("Baseline note")).toBeDisabled();
  });

  it("prevents duplicate selection-link writes while task linking is running", async () => {
    const linkSelection = deferred<any>();
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "task.getOutboxReadModel") {
          return {
            entries: [],
            hasQueuedWrites: false,
            openPluginToSyncMessage:
              "Open this Figma file and run the plugin to retry pending sync items."
          } as TResponse;
        }

        if (message.type === "task.getLocalAuditTimeline") {
          return { fileKey: "current-file", entries: [], hasEntries: false } as TResponse;
        }

        if (message.type === "task.linkSelectionToTask") {
          return linkSelection.promise as Promise<TResponse>;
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
    };

    renderPanel(<TaskPanel bridge={bridge} />);
    fireEvent.click(screen.getByRole("button", { name: /Link/ }));

    await waitFor(() => expect(screen.getByRole("button", { name: /Link/ })).toBeDisabled());
  });

  it("uses the active fetched task for writes when the lookup draft changes", async () => {
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "task.getOutboxReadModel") {
        return {
          entries: [],
          hasQueuedWrites: false,
          openPluginToSyncMessage:
            "Open this Figma file and run the plugin to retry pending sync items."
        } as TResponse;
      }

      if (message.type === "task.getLocalAuditTimeline") {
        return { fileKey: "current-file", entries: [], hasEntries: false } as TResponse;
      }

      if (message.type === "task.getTaskPanelReadModel") {
        return {
          item: {
            provider: "azure-devops",
            id: "work-item-42",
            key: "UX-42",
            title: "Checkout form",
            state: "Ready",
            comments: [],
            pullRequests: [],
            commits: [],
            branches: [],
            links: [],
            capabilities: {}
          },
          developmentFeed: null,
          acceptanceCriteria: { label: "Acceptance Criteria", isEmpty: true },
          developmentStatus: { pullRequestBadges: [], commitMessages: [], branchNames: [] },
          freshnessBadges: []
        } as TResponse;
      }

      if (message.type === "task.addComment") {
        return true as TResponse;
      }

      return {} as TResponse;
    });
    const bridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderPanel(<TaskPanel bridge={bridge} />);
    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), {
      target: { value: "UX-42" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Fetch task" }));
    expect(await screen.findByText("Checkout form")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), {
      target: { value: "UX-99" }
    });
    fireEvent.change(screen.getByLabelText("Comment"), {
      target: { value: "Spacing is ready." }
    });
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));

    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          itemId: "work-item-42",
          markdownMessage: "Spacing is ready.",
          type: "task.addComment"
        })
      )
    );
    expect(send).not.toHaveBeenCalledWith(
      expect.objectContaining({ itemId: "UX-99", type: "task.addComment" })
    );
  });

  it("keeps the task comment draft stable while a comment write is pending", async () => {
    const addComment = deferred<any>();
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "task.getOutboxReadModel") {
          return {
            entries: [],
            hasQueuedWrites: false,
            openPluginToSyncMessage:
              "Open this Figma file and run the plugin to retry pending sync items."
          } as TResponse;
        }

        if (message.type === "task.getLocalAuditTimeline") {
          return { fileKey: "current-file", entries: [], hasEntries: false } as TResponse;
        }

        if (message.type === "task.addComment") {
          return addComment.promise as Promise<TResponse>;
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
    };

    renderPanel(<TaskPanel bridge={bridge} />);
    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), {
      target: { value: "UX-42" }
    });
    fireEvent.change(screen.getByLabelText("Comment"), {
      target: { value: "Spacing is ready." }
    });
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Comment" })).toBeDisabled()
    );
    expect(screen.getByLabelText("Comment")).toBeDisabled();
  });

  it("keeps the task branch draft stable while a branch write is pending", async () => {
    const linkBranch = deferred<any>();
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "task.getOutboxReadModel") {
          return {
            entries: [],
            hasQueuedWrites: false,
            openPluginToSyncMessage:
              "Open this Figma file and run the plugin to retry pending sync items."
          } as TResponse;
        }

        if (message.type === "task.getLocalAuditTimeline") {
          return { fileKey: "current-file", entries: [], hasEntries: false } as TResponse;
        }

        if (message.type === "task.linkBranch") {
          return linkBranch.promise as Promise<TResponse>;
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
    };

    renderPanel(<TaskPanel bridge={bridge} />);
    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), {
      target: { value: "UX-42" }
    });
    fireEvent.change(screen.getByLabelText("Branch"), {
      target: { value: "feature/checkout-form" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Branch" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Branch" })).toBeDisabled()
    );
    expect(screen.getByLabelText("Branch")).toBeDisabled();
  });

  it("keeps the handoff status stable while a status write is pending", async () => {
    const pushStatus = deferred<any>();
    const bridge: PluginBridgeClient = {
      send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
        if (message.type === "task.getOutboxReadModel") {
          return {
            entries: [],
            hasQueuedWrites: false,
            openPluginToSyncMessage:
              "Open this Figma file and run the plugin to retry pending sync items."
          } as TResponse;
        }

        if (message.type === "task.getLocalAuditTimeline") {
          return { fileKey: "current-file", entries: [], hasEntries: false } as TResponse;
        }

        if (message.type === "task.pushHandoffStatus") {
          return pushStatus.promise as Promise<TResponse>;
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
    };

    renderPanel(<TaskPanel bridge={bridge} />);
    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), {
      target: { value: "UX-42" }
    });
    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "needs-review" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Push status" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Push status" })).toBeDisabled()
    );
    expect(screen.getByLabelText("Status")).toBeDisabled();
  });

  it("prevents duplicate queued-write retry requests for the same row", async () => {
    const replay = deferred<any>();
    const send = vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
      if (message.type === "task.getOutboxReadModel") {
        return {
          entries: [
            {
              id: "outbox-1",
              operationLabel: "Comment on UX-42",
              status: "failed",
              statusLabel: "failed",
              attemptLabel: "1 of 3 attempts",
              canRetry: true,
              canDiscard: true,
              redactedFieldLabels: [],
              safeDiagnostic: "{}"
            }
          ],
          hasQueuedWrites: true,
          openPluginToSyncMessage:
            "Open this Figma file and run the plugin to retry pending sync items."
        } as TResponse;
      }

      if (message.type === "task.getLocalAuditTimeline") {
        return { fileKey: "current-file", entries: [], hasEntries: false } as TResponse;
      }

      if (message.type === "task.replayQueuedWrite") {
        return replay.promise as Promise<TResponse>;
      }

      return {
        item: null,
        developmentFeed: null,
        acceptanceCriteria: { label: "Acceptance Criteria", isEmpty: true },
        developmentStatus: { pullRequestBadges: [], commitMessages: [], branchNames: [] },
        freshnessBadges: []
      } as TResponse;
    });
    const bridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    renderPanel(<TaskPanel bridge={bridge} />);

    const retry = await screen.findByRole("button", { name: "Retry pending sync outbox-1" });
    fireEvent.click(retry);
    fireEvent.click(retry);

    await waitFor(() => expect(retry).toBeDisabled());
    expect(send.mock.calls.filter(([message]) => message.type === "task.replayQueuedWrite"))
      .toHaveLength(1);
  });
});
