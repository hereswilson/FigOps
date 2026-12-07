import { describe, expect, it, vi } from "vitest";
import { setupMediator } from "@app/MediatorSetup";
import { emptySelectionSnapshot, type SelectionSnapshot } from "@core/figma/SelectionSnapshot";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import { GetHandoffPreparationQuery, SetCodegenFrameworkCommand } from "@modules/code-generation/PublicAPI/messages";
import { TaskWriteOutbox } from "@modules/task-management/Application/OutboxHandlers";
import { PushDesignSpecHandler } from "@modules/task-management/Application/TaskHandlers";
import type { IDesignSpecWriter } from "@modules/task-management/Domain/TaskPorts";
import { ClientStorageOutboxRepository } from "@modules/task-management/Infrastructure/ClientStorageOutboxRepository";
import { InMemoryTaskWriter } from "@modules/task-management/Infrastructure/InMemoryTaskWriter";
import { MockSourceControlReader } from "@modules/task-management/Infrastructure/MockSourceControlReader";
import { MockTaskReader } from "@modules/task-management/Infrastructure/MockTaskReader";
import { StaticTaskProviderRegistry } from "@modules/task-management/Infrastructure/StaticTaskProviderRegistry";
import { PushDesignSpecCommand } from "@modules/task-management/PublicAPI/messages";
import { adoResolver } from "./taskManagementTestHelpers";

const selection: SelectionSnapshot = {
  selectedNodeIds: ["1:1"],
  nodes: [{
    id: "1:1",
    name: "Checkout confirmation",
    type: "FRAME",
    layoutMode: "VERTICAL",
    boundVariables: { fills: ["Color/Success"] },
    fills: [{ type: "SOLID", color: { r: 0.1, g: 0.2, b: 0.3 } }],
    children: [{ id: "1:2", name: "Confirmation label", type: "TEXT", text: "Order confirmed" }]
  }]
};

const harness = async (snapshot: SelectionSnapshot = selection) => {
  const writer = new InMemoryTaskWriter();
  const pushDesignSpec = vi.fn<IDesignSpecWriter["pushDesignSpec"]>(async () => true);
  writer.pushDesignSpec = pushDesignSpec;
  const registry = new StaticTaskProviderRegistry({
    "azure-devops": { reader: new MockTaskReader(), writer, sourceControl: new MockSourceControlReader() }
  });
  const selectionProvider = { getCurrentSelection: vi.fn(async () => snapshot) };
  const versionHistory = { saveVersionSnapshot: vi.fn(async () => ({ id: "version-1" })) };
  const publishEvent = vi.fn();
  const outbox = new TaskWriteOutbox(new ClientStorageOutboxRepository(new InMemoryStorageProvider()));
  const enqueue = vi.spyOn(outbox, "enqueueFailedWrite");
  const mediator = setupMediator({ runtime: "memory" });
  await mediator.send(new SetCodegenFrameworkCommand("reactJsx"));
  const handler = new PushDesignSpecHandler(
    adoResolver(), registry, selectionProvider, versionHistory, publishEvent, outbox, mediator
  );
  return { handler, selectionProvider, versionHistory, publishEvent, enqueue, mediator, pushDesignSpec };
};

describe("selection-backed design spec push", () => {
  it("pushes the actual prepared handoff and tokens from one current selection snapshot", async () => {
    const subject = await harness();
    const prepared = await subject.mediator.send(new GetHandoffPreparationQuery(undefined, selection));

    await expect(subject.handler.handle(new PushDesignSpecCommand("42", ""))).resolves.toBe(true);

    expect(subject.selectionProvider.getCurrentSelection).toHaveBeenCalledOnce();
    expect(subject.pushDesignSpec).toHaveBeenCalledOnce();
    const request = subject.pushDesignSpec.mock.calls[0]![0];
    expect(request.markdownSpec).toContain("Checkout confirmation");
    expect(request.markdownSpec).toContain("Order confirmed");
    expect(request.markdownSpec).toContain(prepared.snippet.code);
    expect(request.markdownSpec).toContain(prepared.livingTokenDocumentation!.markdown);
    expect(request.markdownSpec).toContain("Figma version snapshot: version-1");
    expect(request.markdownSpec).not.toContain("Design spec exported from FigOps.");
    expect(request.designTokens).toEqual({
      "Checkout confirmation.fills": "Color/Success",
      "Checkout confirmation.fill.1": "#1a334d"
    });
    expect(subject.versionHistory.saveVersionSnapshot).toHaveBeenCalledWith({
      title: "FigOps design spec for 42",
      description: expect.stringContaining(prepared.snippet.code)
    });
  });

  it("does not invent a color when the selected design has no tokens or fills", async () => {
    const tokenlessSelection: SelectionSnapshot = {
      selectedNodeIds: ["2:1"],
      nodes: [{ id: "2:1", name: "Empty state", type: "TEXT", text: "No orders yet" }]
    };
    const subject = await harness();
    subject.selectionProvider.getCurrentSelection.mockResolvedValueOnce(tokenlessSelection);

    await subject.handler.handle(new PushDesignSpecCommand("42", "", { "color.primary": "#2563eb" }));

    expect(subject.selectionProvider.getCurrentSelection).toHaveBeenCalledOnce();
    expect(subject.pushDesignSpec).toHaveBeenCalledWith(expect.objectContaining({ designTokens: {} }));
    expect(subject.pushDesignSpec.mock.calls[0]![0].markdownSpec).toContain("No orders yet");
    expect(JSON.stringify(subject.pushDesignSpec.mock.calls)).not.toContain("#2563eb");
  });

  it.each([
    emptySelectionSnapshot(),
    { selectedNodeIds: ["1:1"], nodes: [] },
    { selectedNodeIds: [], nodes: selection.nodes }
  ])("rejects missing selection before saving, writing, publishing or queuing (%j)", async (snapshot) => {
    const subject = await harness(snapshot);

    await expect(subject.handler.handle(new PushDesignSpecCommand("42", ""))).rejects.toMatchObject({
      code: "task.design_spec.selection_required"
    });

    expect(subject.versionHistory.saveVersionSnapshot).not.toHaveBeenCalled();
    expect(subject.pushDesignSpec).not.toHaveBeenCalled();
    expect(subject.publishEvent).not.toHaveBeenCalled();
    expect(subject.enqueue).not.toHaveBeenCalled();
  });

  it("rejects empty prepared source before saving or writing a spec", async () => {
    const subject = await harness();
    const prepared = await subject.mediator.send(new GetHandoffPreparationQuery(undefined, selection));
    vi.spyOn(subject.mediator, "send").mockResolvedValueOnce({
      ...prepared,
      snippet: { ...prepared.snippet, code: " " }
    });

    await expect(subject.handler.handle(new PushDesignSpecCommand("42", ""))).rejects.toMatchObject({
      code: "task.design_spec.source_required"
    });

    expect(subject.versionHistory.saveVersionSnapshot).not.toHaveBeenCalled();
    expect(subject.pushDesignSpec).not.toHaveBeenCalled();
    expect(subject.enqueue).not.toHaveBeenCalled();
  });

  it("does not queue a write when handoff preparation fails", async () => {
    const subject = await harness();
    vi.spyOn(subject.mediator, "send").mockRejectedValueOnce(new Error("Handoff unavailable"));

    await expect(subject.handler.handle(new PushDesignSpecCommand("42", ""))).rejects.toThrow("Handoff unavailable");

    expect(subject.versionHistory.saveVersionSnapshot).not.toHaveBeenCalled();
    expect(subject.pushDesignSpec).not.toHaveBeenCalled();
    expect(subject.enqueue).not.toHaveBeenCalled();
  });

  it("queues the prepared content, not a later selection, when the provider write fails", async () => {
    const subject = await harness();
    subject.pushDesignSpec.mockRejectedValueOnce(new Error("Provider unavailable"));

    await expect(subject.handler.handle(new PushDesignSpecCommand("42", ""))).resolves.toBe(false);

    const request = subject.pushDesignSpec.mock.calls[0]![0];
    expect(request.markdownSpec).toContain("Order confirmed");
    expect(subject.selectionProvider.getCurrentSelection).toHaveBeenCalledOnce();
    expect(subject.enqueue).toHaveBeenCalledWith(expect.objectContaining({
      payload: { markdownSpec: request.markdownSpec, designTokens: request.designTokens }
    }));
  });
});
