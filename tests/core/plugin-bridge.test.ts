import { describe, expect, it, vi } from "vitest";
import { AppError } from "@core/errors/AppError";
import { Mediator } from "@core/messaging/Mediator";
import {
  createBrowserPluginBridge,
  type PluginBridgeRequestEnvelope
} from "@core/plugin-bridge/PluginBridge";
import {
  handlePluginBridgeMessage,
  isPluginBridgeRequest
} from "@core/plugin-bridge/handlePluginBridgeMessage";

describe("plugin bridge", () => {
  it("recognizes bridge request envelopes and rejects unrelated messages", () => {
    expect(isPluginBridgeRequest({ id: "1", kind: "figops-request", dispatch: "send" })).toBe(
      true
    );
    expect(isPluginBridgeRequest({ id: "1", kind: "figops-response" })).toBe(false);
    expect(isPluginBridgeRequest(null)).toBe(false);
  });

  it("dispatches bridge requests through the mediator and posts success or error responses", async () => {
    const mediator = new Mediator();
    const posted: unknown[] = [];
    mediator.registerRequest("example.query", async (message: any) => `Hello ${message.name}`);

    await handlePluginBridgeMessage(
      mediator,
      {
        id: "ok-1",
        kind: "figops-request",
        dispatch: "send",
        message: { type: "example.query", name: "Figma" }
      } as PluginBridgeRequestEnvelope,
      (message) => posted.push(message)
    );

    await handlePluginBridgeMessage(
      mediator,
      {
        id: "err-1",
        kind: "figops-request",
        dispatch: "send",
        message: { type: "missing.query" }
      } as PluginBridgeRequestEnvelope,
      (message) => posted.push(message)
    );

    expect(posted).toEqual([
      {
        id: "ok-1",
        kind: "figops-response",
        ok: true,
        value: "Hello Figma"
      },
      {
        id: "err-1",
        kind: "figops-response",
        ok: false,
        error: expect.objectContaining({
          code: "core.mediator.missing_handler",
          message: 'No mediator handler registered for "missing.query".',
          operation: "mediator.send",
          severity: "error",
          slice: "core"
        })
      }
    ]);
  });

  it("posts safe structured error envelopes across the plugin boundary", async () => {
    const mediator = new Mediator();
    const posted: unknown[] = [];
    mediator.registerRequest("secrets.query", () => {
      throw new Error("access_token=secret-token Authorization: Bearer more-secret");
    });

    await handlePluginBridgeMessage(
      mediator,
      {
        id: "err-2",
        kind: "figops-request",
        dispatch: "send",
        message: { type: "secrets.query" }
      } as PluginBridgeRequestEnvelope,
      (message) => posted.push(message)
    );

    expect(posted).toEqual([
      {
        id: "err-2",
        kind: "figops-response",
        ok: false,
        error: expect.objectContaining({
          code: "core.unexpected_error",
          message: "access_token=[redacted] Authorization: Bearer [redacted]",
          operation: "secrets.query",
          slice: "core"
        })
      }
    ]);
    expect(JSON.stringify(posted)).not.toContain("secret-token");
    expect(JSON.stringify(posted)).not.toContain("more-secret");
    expect(JSON.stringify(posted)).not.toContain("stack");
    expect(JSON.stringify(posted)).not.toContain("cause");
  });

  it("can reject bridge payloads before mediator execution", async () => {
    const mediator = new Mediator();
    const handler = vi.fn(async () => "should-not-run");
    const posted: unknown[] = [];
    mediator.registerRequest("example.query", handler);

    await handlePluginBridgeMessage(
      mediator,
      {
        id: "blocked-1",
        kind: "figops-request",
        dispatch: "send",
        message: { type: "example.query", name: "Injected" }
      } as PluginBridgeRequestEnvelope,
      (message) => posted.push(message),
      {
        validateMessage: () => ({
          code: "core.plugin_bridge.invalid_payload",
          message: "Injected bridge request was rejected by policy.",
          ok: false
        })
      }
    );

    expect(handler).not.toHaveBeenCalled();
    expect(posted).toEqual([
      {
        id: "blocked-1",
        kind: "figops-response",
        ok: false,
        error: expect.objectContaining({
          code: "core.plugin_bridge.invalid_payload",
          message: "Injected bridge request was rejected by policy.",
          operation: "example.query",
          slice: "core"
        })
      }
    ]);
  });

  it("sends browser bridge requests and resolves matching plugin responses", async () => {
    const postMessage = vi.spyOn(window.parent, "postMessage").mockImplementation(() => undefined);
    const bridge = createBrowserPluginBridge();

    const result = bridge.send<string>({ type: "example.query" } as any);
    const envelope = postMessage.mock.calls[0]?.[0] as {
      readonly pluginMessage?: PluginBridgeRequestEnvelope<string>;
    };
    const requestId = envelope.pluginMessage?.id;

    expect(requestId).toMatch(/^bridge_[0-9a-z]+$/);
    expect(postMessage).toHaveBeenCalledWith(
      {
        pluginMessage: {
          id: requestId,
          kind: "figops-request",
          dispatch: "send",
          message: { type: "example.query" }
        }
      },
      "*"
    );

    window.dispatchEvent(
      new MessageEvent("message", {
        data: {
          pluginMessage: {
            id: requestId,
            kind: "figops-response",
            ok: true,
            value: "resolved"
          }
        }
      })
    );

    await expect(result).resolves.toBe("resolved");
    vi.restoreAllMocks();
  });

  it("strips phantom response markers before sending UI request objects", () => {
    const postMessage = vi.spyOn(window.parent, "postMessage").mockImplementation(() => undefined);
    const bridge = createBrowserPluginBridge();

    void bridge.send<string>({ type: "example.query", __response: undefined } as any);
    const envelope = postMessage.mock.calls[0]?.[0] as {
      readonly pluginMessage?: PluginBridgeRequestEnvelope<string>;
    };

    expect(envelope.pluginMessage?.message).toEqual({ type: "example.query" });
    expect(envelope.pluginMessage?.message).not.toHaveProperty("__response");
    vi.restoreAllMocks();
  });

  it("rejects browser bridge requests with deserialized app errors", async () => {
    const postMessage = vi.spyOn(window.parent, "postMessage").mockImplementation(() => undefined);
    const bridge = createBrowserPluginBridge();

    const result = bridge.send<string>({ type: "example.query" } as any);
    const envelope = postMessage.mock.calls[0]?.[0] as {
      readonly pluginMessage?: PluginBridgeRequestEnvelope<string>;
    };
    const requestId = envelope.pluginMessage?.id;

    expect(requestId).toMatch(/^bridge_[0-9a-z]+$/);

    window.dispatchEvent(
      new MessageEvent("message", {
        data: {
          pluginMessage: {
            id: requestId,
            kind: "figops-response",
            ok: false,
            error: {
              code: "task-management.unsupported_provider",
              correlationId: "corr-1",
              message: "Provider is not implemented yet.",
              operation: "task.fetch",
              provider: "Notion",
              severity: "warning",
              slice: "task-management"
            }
          }
        }
      })
    );

    await expect(result).rejects.toBeInstanceOf(AppError);
    await expect(result).rejects.toMatchObject({
      code: "task-management.unsupported_provider",
      correlationId: "corr-1",
      provider: "Notion"
    });
    vi.restoreAllMocks();
  });
});
