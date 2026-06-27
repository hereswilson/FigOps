import { describe, expect, it, vi } from "vitest";
import { AppError } from "@core/errors/AppError";
import type { Command, Event } from "@core/messaging/contracts";
import { DuplicateHandlerError, Mediator, MissingHandlerError } from "@core/messaging/Mediator";

class PingCommand implements Command<string> {
  readonly type = "test.ping";
  constructor(readonly name: string) {}
}

class PingedEvent implements Event {
  readonly type = "test.pinged";
  constructor(readonly name: string) {}
}

describe("Mediator", () => {
  it("routes a command to its registered handler", async () => {
    const mediator = new Mediator();
    mediator.registerRequest("test.ping", (command: PingCommand) => `hello ${command.name}`);

    await expect(mediator.send(new PingCommand("FigOps"))).resolves.toBe("hello FigOps");
  });

  it("fans out events to all registered handlers", async () => {
    const mediator = new Mediator();
    const first = vi.fn();
    const second = vi.fn();

    mediator.registerEvent("test.pinged", first);
    mediator.registerEvent("test.pinged", second);

    await mediator.publish(new PingedEvent("ADO"));

    expect(first).toHaveBeenCalledWith(expect.objectContaining({ type: "test.pinged", name: "ADO" }));
    expect(second).toHaveBeenCalledWith(expect.objectContaining({ type: "test.pinged", name: "ADO" }));
  });

  it("fails loudly when a request handler is missing or duplicated", async () => {
    const mediator = new Mediator();

    await expect(mediator.send(new PingCommand("missing"))).rejects.toBeInstanceOf(
      MissingHandlerError
    );

    mediator.registerRequest("test.ping", (command: PingCommand) => command.name);
    expect(() => mediator.registerRequest("test.ping", (command: PingCommand) => command.name))
      .toThrow(DuplicateHandlerError);
  });

  it("normalizes request and event handler failures into redacted app errors", async () => {
    const mediator = new Mediator();
    mediator.registerRequest("test.ping", () => {
      throw new Error("Provider failed with token=secret");
    });
    mediator.registerEvent("test.pinged", () => {
      throw new Error("Authorization: Bearer event-secret");
    });

    await expect(mediator.send(new PingCommand("failure"))).rejects.toMatchObject({
      code: "core.unexpected_error",
      message: "Provider failed with token=[redacted]",
      operation: "test.ping",
      slice: "core"
    });
    await expect(mediator.send(new PingCommand("failure"))).rejects.toBeInstanceOf(AppError);

    await expect(mediator.publish(new PingedEvent("failure"))).rejects.toMatchObject({
      code: "core.unexpected_error",
      message: "Authorization: Bearer [redacted]",
      operation: "test.pinged",
      slice: "core"
    });
  });
});
