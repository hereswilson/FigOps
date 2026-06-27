import { deserializeAppError, type SerializedAppError } from "../errors/AppError";
import { createTraceId } from "@core/ids/TraceIds";
import type { Event, Request } from "@core/messaging/contracts";

export interface PluginBridgeRequestEnvelope<TResponse = unknown> {
  readonly id: string;
  readonly kind: "figops-request";
  readonly dispatch: "send" | "publish";
  readonly message: Request<TResponse> | Event;
}

export interface PluginBridgeResponseEnvelope<TResponse = unknown> {
  readonly id: string;
  readonly kind: "figops-response";
  readonly ok: boolean;
  readonly value?: TResponse;
  readonly error?: SerializedAppError;
}

export interface PluginBridgeClient {
  send<TResponse>(message: Request<TResponse>): Promise<TResponse>;
  publish(message: Event): Promise<void>;
}

export const createBrowserPluginBridge = (): PluginBridgeClient => {
  const pending = new Map<
    string,
    {
      resolve(value: unknown): void;
      reject(error: Error): void;
    }
  >();

  window.addEventListener("message", (event) => {
    const envelope = event.data?.pluginMessage as PluginBridgeResponseEnvelope | undefined;

    if (!envelope || envelope.kind !== "figops-response") {
      return;
    }

    const promise = pending.get(envelope.id);
    if (!promise) {
      return;
    }

    pending.delete(envelope.id);

    if (envelope.ok) {
      promise.resolve(envelope.value);
      return;
    }

    promise.reject(
      deserializeAppError(
        envelope.error ?? {
          code: "core.plugin_bridge.missing_error_envelope",
          correlationId: "figops-missing-error-envelope",
          message: "Unknown plugin bridge error.",
          operation: "pluginBridge.receive",
          severity: "error",
          slice: "core"
        }
      )
    );
  });

  return {
    send<TResponse>(message: Request<TResponse>): Promise<TResponse> {
      const id = createTraceId("bridge");

      const envelope: PluginBridgeRequestEnvelope<TResponse> = {
        id,
        kind: "figops-request",
        dispatch: "send",
        message: toBridgeMessage(message) as Request<TResponse>
      };

      parent.postMessage({ pluginMessage: envelope }, "*");

      return new Promise<TResponse>((resolve, reject) => {
        pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      });
    },
    publish(message: Event): Promise<void> {
      const id = createTraceId("bridge");

      const envelope: PluginBridgeRequestEnvelope<void> = {
        id,
        kind: "figops-request",
        dispatch: "publish",
        message: toBridgeMessage(message) as Event
      };

      parent.postMessage({ pluginMessage: envelope }, "*");

      return new Promise<void>((resolve, reject) => {
        pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      });
    }
  };
};

const toBridgeMessage = (message: Request | Event): Request | Event => {
  if (
    typeof message !== "object" ||
    message === null ||
    !Object.prototype.hasOwnProperty.call(message, "__response")
  ) {
    return message;
  }

  const bridgeMessage = { ...(message as unknown as Record<string, unknown>) };
  delete bridgeMessage.__response;
  return bridgeMessage as unknown as Request | Event;
};
