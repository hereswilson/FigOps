import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { registerVisualQaComposition } from "@app/composition/VisualQaComposition";
import { createMediatorRegistration } from "@app/composition/MediatorRegistration";
import { Mediator } from "@core/messaging/Mediator";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import { CodegenMessageTypes } from "@modules/code-generation/PublicAPI";
import { TaskMessageTypes } from "@modules/task-management/PublicAPI";
import { VisualQaPanel } from "@modules/visual-qa/UI/VisualQaPanel";
import { ApproveVisualBaselineCommand } from "@modules/visual-qa/PublicAPI";

const setup = (linked: boolean, written = true) => {
  const mediator = new Mediator();
  const storage = new InMemoryStorageProvider();
  const addComment = vi.fn(async () => written);
  mediator.registerRequest(CodegenMessageTypes.getSelectionSnapshot, async () => ({ selectedNodeIds: ["1:2"], nodes: [] }));
  mediator.registerRequest(TaskMessageTypes.getLinkedTask, async () => linked ? { id: "UX-42" } : null);
  registerVisualQaComposition({ mediator, registration: createMediatorRegistration(mediator), runtime: "memory", storage, onMismatchCommentRequested: addComment });
  const bridge: PluginBridgeClient = { send: (request) => mediator.send(request), publish: (event) => mediator.publish(event) };
  const renderPanel = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><VisualQaPanel bridge={bridge} /></QueryClientProvider>);
  return { mediator, addComment, renderPanel };
};

describe("VisualQaPanel mismatch logging", () => {
  it("writes the mismatch to the selected frame's linked item", async () => {
    const { addComment, renderPanel } = setup(true);
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Log mismatch" }));
    expect(await screen.findByText("Visual mismatch comment sent.")).toBeInTheDocument();
    expect(addComment).toHaveBeenCalledWith("UX-42", "Visual mismatch logged from FigOps.");
  });

  it("reports an unlinked selection honestly without attempting a provider comment", async () => {
    const { addComment, renderPanel } = setup(false);
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Log mismatch" }));
    expect(await screen.findByRole("alert", { name: "Visual QA feedback" })).toHaveTextContent("Select a linked frame before logging a mismatch.");
    expect(addComment).not.toHaveBeenCalled();
    expect(screen.queryByText("Visual mismatch recorded.")).not.toBeInTheDocument();
  });

  it("does not claim a provider comment was sent when the write was queued", async () => {
    const { renderPanel } = setup(true, false);
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "Log mismatch" }));
    expect(await screen.findByRole("alert", { name: "Visual QA feedback" })).toHaveTextContent("Visual mismatch comment was not sent. Check Pending Sync.");
  });

  it("rehydrates baseline summary when the panel is reopened", async () => {
    const { mediator, renderPanel } = setup(true);
    await mediator.send(new ApproveVisualBaselineCommand("accepted", "https://staging.example.test", { width: 1440, height: 900, name: "desktop" }));
    renderPanel();
    expect(await screen.findByLabelText("Latest baseline decision")).toHaveTextContent("1 accepted");
  });
});
