import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import { figOpsQueryKeys } from "@core/ui/queryKeys";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { TaskPanel } from "@modules/task-management";

const renderPanel = (ui: ReactNode) => {
  const queryClient = createFigOpsQueryClient();
  const view = render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);

  return { ...view, queryClient };
};

const createBridge = (): PluginBridgeClient => ({
  publish: vi.fn(),
  send: vi.fn(async <TResponse,>(message: any): Promise<TResponse> => {
    if (message.type === "task.getTaskPanelReadModel") {
      return {
        item: null,
        developmentFeed: null,
        acceptanceCriteria: { isEmpty: true, label: "Acceptance Criteria" },
        developmentStatus: { branchNames: [], commitMessages: [], pullRequestBadges: [] },
        freshnessBadges: []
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

    return true as TResponse;
  }) as PluginBridgeClient["send"]
});

describe("TaskPanel doctrine pass", () => {
  it("starts with empty task, sprint, and branch fields and disables writes until required input exists", () => {
    renderPanel(<TaskPanel bridge={createBridge()} />);

    expect(screen.getByLabelText("Ticket ID / Key")).toHaveValue("");
    expect(screen.getByLabelText("Sprint")).toHaveValue("");

    expect(screen.getByRole("button", { name: "Fetch task" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Link" })).toBeDisabled();
    ["Coverage", "Status", "Spec", "Canvas", "Push status", "Comment", "Branch"].forEach(
      (name) => expect(screen.queryByRole("button", { name })).not.toBeInTheDocument()
    );
    expect(screen.queryByLabelText("Comment")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Branch")).not.toBeInTheDocument();
    expect(screen.getByText("Task actions unlock after a ticket or sprint is entered."))
      .toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), { target: { value: "ADO-42" } });
    expect(screen.getByRole("button", { name: "Fetch task" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Link" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Status" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Spec" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Canvas" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Push status" })).toBeEnabled();
    expect(screen.getByLabelText("Comment")).toHaveValue("");
    expect(screen.getByLabelText("Branch")).toHaveValue("");

    fireEvent.change(screen.getByLabelText("Comment"), {
      target: { value: "Padding is off." }
    });
    expect(screen.getByRole("button", { name: "Comment" })).toBeEnabled();

    fireEvent.change(screen.getByLabelText("Branch"), {
      target: { value: "feature/checkout-form" }
    });
    expect(screen.getByRole("button", { name: "Branch" })).toBeEnabled();

    fireEvent.change(screen.getByLabelText("Sprint"), { target: { value: "Sprint 12" } });
    expect(screen.getByRole("button", { name: "Coverage" })).toBeEnabled();
  });

  it("invalidates the development feed key when refreshing an already active task", async () => {
    const bridge = createBridge();
    const { queryClient } = renderPanel(<TaskPanel bridge={bridge} />);
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    fireEvent.change(screen.getByLabelText("Ticket ID / Key"), { target: { value: "ADO-42" } });
    fireEvent.click(screen.getByRole("button", { name: "Fetch task" }));
    await waitFor(() =>
      expect(bridge.send).toHaveBeenCalledWith(
        expect.objectContaining({ itemId: "ADO-42", type: "task.getTaskPanelReadModel" })
      )
    );

    await waitFor(() => expect(screen.getByRole("button", { name: "Fetch task" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Fetch task" }));

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: figOpsQueryKeys.task.panel("ADO-42")
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: figOpsQueryKeys.task.developmentFeed("ADO-42")
    });
  });
});
