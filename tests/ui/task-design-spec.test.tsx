import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import { AppError } from "@core/errors/AppError";
import type { Request } from "@core/messaging/contracts";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { TaskPanel } from "@modules/task-management/UI/TaskPanel";

const renderPanel = (push: () => Promise<boolean>) => {
  const send = vi.fn(async <TResponse,>(message: Request<TResponse>): Promise<TResponse> => {
    if (message.type === "task.pushDesignSpec") return await push() as TResponse;
    if (message.type === "task.getTaskPanelReadModel") return null as TResponse;
    return { entries: [], hasEntries: false, hasQueuedWrites: false } as TResponse;
  });
  const bridge: PluginBridgeClient = { send: send as PluginBridgeClient["send"], publish: vi.fn() };
  render(
    <QueryClientProvider client={createFigOpsQueryClient()}>
      <TaskPanel bridge={bridge} initialItemId="42" />
    </QueryClientProvider>
  );
  return { send };
};

describe("TaskPanel design spec", () => {
  it("requests a selection-backed spec without fabricated UI content or tokens", async () => {
    const { send } = renderPanel(async () => true);
    fireEvent.click(await screen.findByRole("button", { name: "Spec" }));

    await waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: "task.pushDesignSpec", itemId: "42", markdownSpec: "", designTokens: {}
    })));
    expect(await screen.findByText("Design spec recorded.")).toBeInTheDocument();
  });

  it("reports missing selection without claiming the spec was recorded or queued", async () => {
    renderPanel(async () => {
      throw new AppError({
        code: "task.design_spec.selection_required",
        message: "Select a frame or component before pushing a design spec.",
        severity: "warning", slice: "task-management", operation: "task.pushDesignSpec"
      });
    });
    fireEvent.click(await screen.findByRole("button", { name: "Spec" }));

    await waitFor(() => expect(screen.getByRole("status", { name: "Task panel feedback" }))
      .toHaveTextContent("Select a frame or component before pushing a design spec."));
    expect(screen.queryByText("Design spec recorded.")).not.toBeInTheDocument();
    expect(screen.queryByText("Design spec queued locally.")).not.toBeInTheDocument();
  });
});
