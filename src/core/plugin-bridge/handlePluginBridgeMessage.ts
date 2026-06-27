import { AppError, serializeAppError, toAppError } from "../errors/AppError";
import type { Mediator } from "@core/messaging/Mediator";
import type { Event, Request } from "@core/messaging/contracts";
import type {
  PluginBridgeRequestEnvelope,
  PluginBridgeResponseEnvelope
} from "./PluginBridge";
import type { PluginBridgeMessageValidator } from "./BridgeMessageValidation";

export const isPluginBridgeRequest = (
  message: unknown
): message is PluginBridgeRequestEnvelope => {
  return (
    typeof message === "object" &&
    message !== null &&
    (message as PluginBridgeRequestEnvelope).kind === "figops-request" &&
    typeof (message as PluginBridgeRequestEnvelope).id === "string"
  );
};

export const handlePluginBridgeMessage = async (
  mediator: Mediator,
  envelope: PluginBridgeRequestEnvelope,
  postMessage: (message: PluginBridgeResponseEnvelope) => void,
  options: { readonly validateMessage?: PluginBridgeMessageValidator } = {}
): Promise<void> => {
  try {
    const messageType = pluginBridgeMessageType(envelope.message);
    if (!messageType) {
      throw new AppError({
        code: "core.plugin_bridge.invalid_request",
        message: "Plugin bridge request is missing a message type.",
        operation: "pluginBridge.handleMessage",
        severity: "error",
        slice: "core"
      });
    }

    if (envelope.dispatch !== "send" && envelope.dispatch !== "publish") {
      throw new AppError({
        code: "core.plugin_bridge.invalid_dispatch",
        message: "Plugin bridge request uses an unsupported dispatch mode.",
        operation: messageType,
        severity: "error",
        slice: "core"
      });
    }

    const validation = options.validateMessage?.(envelope);
    if (validation && !validation.ok) {
      throw new AppError({
        code: validation.code,
        message: validation.message,
        operation: messageType,
        severity: "error",
        slice: "core"
      });
    }

    const value =
      envelope.dispatch === "publish"
        ? await mediator.publish(envelope.message as Event)
        : await mediator.send(envelope.message as Request);
    postMessage({
      id: envelope.id,
      kind: "figops-response",
      ok: true,
      value
    });
  } catch (error) {
    postMessage({
      id: envelope.id,
      kind: "figops-response",
      ok: false,
      error: serializeAppError(
        toAppError(error, {
          operation: pluginBridgeMessageType(envelope.message) ?? "pluginBridge.handleMessage",
          slice: "core"
        })
      )
    });
  }
};

const pluginBridgeMessageType = (message: unknown): string | undefined => {
  if (typeof message !== "object" || message === null || !("type" in message)) {
    return undefined;
  }

  const maybeType = (message as { readonly type?: unknown }).type;
  return typeof maybeType === "string" && maybeType.length > 0 ? maybeType : undefined;
};
