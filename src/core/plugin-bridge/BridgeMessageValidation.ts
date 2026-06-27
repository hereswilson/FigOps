import type { PluginBridgeRequestEnvelope } from "./PluginBridge";

export interface PluginBridgeMessageValidationFailure {
  readonly code: string;
  readonly message: string;
  readonly ok: false;
}

export type PluginBridgeMessageValidationResult =
  | { readonly ok: true }
  | PluginBridgeMessageValidationFailure;

export type PluginBridgeMessageValidator = (
  envelope: PluginBridgeRequestEnvelope
) => PluginBridgeMessageValidationResult;

export interface BridgeMessageSafetyOptions {
  readonly maxArrayLength?: number;
  readonly maxDepth?: number;
  readonly maxObjectKeys?: number;
  readonly maxStringLength?: number;
  readonly maxTypedArrayBytes?: number;
}

const dangerousPropertyNames = new Set(["__proto__", "constructor", "prototype"]);

export const validateBridgeMessageSafety = (
  value: unknown,
  options: BridgeMessageSafetyOptions = {}
): PluginBridgeMessageValidationResult => {
  const state = {
    maxArrayLength: options.maxArrayLength ?? 5_000,
    maxDepth: options.maxDepth ?? 12,
    maxObjectKeys: options.maxObjectKeys ?? 250,
    maxStringLength: options.maxStringLength ?? 100_000,
    maxTypedArrayBytes: options.maxTypedArrayBytes ?? 4_000_000,
    seen: new WeakSet<object>()
  };

  return validateValue(value, "$", 0, state);
};

const validateValue = (
  value: unknown,
  path: string,
  depth: number,
  state: {
    readonly maxArrayLength: number;
    readonly maxDepth: number;
    readonly maxObjectKeys: number;
    readonly maxStringLength: number;
    readonly maxTypedArrayBytes: number;
    readonly seen: WeakSet<object>;
  }
): PluginBridgeMessageValidationResult => {
  if (value === null || value === undefined || typeof value === "boolean") {
    return { ok: true };
  }

  if (typeof value === "string") {
    return value.length <= state.maxStringLength
      ? { ok: true }
      : invalid(`${path} exceeds the ${state.maxStringLength} character bridge limit.`);
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? { ok: true } : invalid(`${path} must be a finite number.`);
  }

  if (typeof value !== "object") {
    return invalid(`${path} must be JSON-serializable bridge data.`);
  }

  if (depth > state.maxDepth) {
    return invalid(`${path} exceeds the bridge message nesting limit.`);
  }

  if (ArrayBuffer.isView(value)) {
    return value.byteLength <= state.maxTypedArrayBytes
      ? { ok: true }
      : invalid(`${path} exceeds the ${state.maxTypedArrayBytes} byte typed-array bridge limit.`);
  }

  if (value instanceof ArrayBuffer) {
    return value.byteLength <= state.maxTypedArrayBytes
      ? { ok: true }
      : invalid(`${path} exceeds the ${state.maxTypedArrayBytes} byte buffer bridge limit.`);
  }

  if (state.seen.has(value)) {
    return invalid(`${path} cannot contain circular references.`);
  }
  state.seen.add(value);

  if (Array.isArray(value)) {
    if (value.length > state.maxArrayLength) {
      return invalid(`${path} exceeds the ${state.maxArrayLength} item bridge array limit.`);
    }

    for (let index = 0; index < value.length; index += 1) {
      const result = validateValue(value[index], `${path}[${index}]`, depth + 1, state);
      if (!result.ok) return result;
    }

    return { ok: true };
  }

  const symbolKeys = Object.getOwnPropertySymbols(value);
  if (symbolKeys.length > 0) {
    return invalid(`${path} cannot contain symbol keys.`);
  }

  const descriptors = Object.getOwnPropertyDescriptors(value);
  const entries = Object.entries(descriptors);
  if (entries.length > state.maxObjectKeys) {
    return invalid(`${path} exceeds the ${state.maxObjectKeys} key bridge object limit.`);
  }

  for (const [key, descriptor] of entries) {
    if (dangerousPropertyNames.has(key)) {
      return invalid(`${path}.${key} is not allowed in bridge messages.`);
    }

    if ("get" in descriptor || "set" in descriptor) {
      return invalid(`${path}.${key} cannot use accessors in bridge messages.`);
    }

    const result = validateValue(descriptor.value, `${path}.${key}`, depth + 1, state);
    if (!result.ok) return result;
  }

  return { ok: true };
};

export const invalidBridgePayload = (message: string): PluginBridgeMessageValidationFailure => ({
  code: "core.plugin_bridge.invalid_payload",
  message,
  ok: false
});

const invalid = (message: string): PluginBridgeMessageValidationFailure =>
  invalidBridgePayload(message);
