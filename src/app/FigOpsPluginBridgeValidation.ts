import {
  invalidBridgePayload,
  validateBridgeMessageSafety,
  type PluginBridgeMessageValidationResult,
  type PluginBridgeMessageValidator
} from "@core/plugin-bridge/BridgeMessageValidation";
import { codegenRequestValidators } from "./plugin-bridge-validation/CodegenBridgeValidators";
import { implementationIntakeRequestValidators } from "./plugin-bridge-validation/ImplementationIntakeBridgeValidators";
import { settingsRequestValidators } from "./plugin-bridge-validation/SettingsBridgeValidators";
import { taskRequestValidators } from "./plugin-bridge-validation/TaskBridgeValidators";
import { uiPreferencesRequestValidators } from "./plugin-bridge-validation/UiPreferencesBridgeValidators";
import {
  visualQaEventValidators,
  visualQaRequestValidators
} from "./plugin-bridge-validation/VisualQaBridgeValidators";
import type {
  MessageRecord,
  MessageShapeValidatorMap
} from "./plugin-bridge-validation/BridgeValidationShared";

const requestValidators: MessageShapeValidatorMap = {
  ...uiPreferencesRequestValidators,
  ...settingsRequestValidators,
  ...taskRequestValidators,
  ...codegenRequestValidators,
  ...implementationIntakeRequestValidators,
  ...visualQaRequestValidators
};

const eventValidators: MessageShapeValidatorMap = {
  ...visualQaEventValidators
};

export const createFigOpsPluginBridgeValidator = (): PluginBridgeMessageValidator => (envelope) => {
  const message = asRecord(envelope.message);
  if (!message) {
    return invalidBridgePayload("Bridge message must be an object.");
  }

  const safety = validateBridgeMessageSafety(message);
  if (!safety.ok) {
    return safety;
  }

  return validateMessageDispatch(message, envelope.dispatch);
};

const validateMessageDispatch = (
  message: MessageRecord,
  dispatch: "publish" | "send"
): PluginBridgeMessageValidationResult => {
  const messageType = typeof message.type === "string" ? message.type : "";
  const requestValidator = requestValidators[messageType];
  const eventValidator = eventValidators[messageType];

  if (requestValidator) {
    return dispatch === "send"
      ? requestValidator(message)
      : invalidDispatch(`${messageType} must be sent as a request.`);
  }

  if (eventValidator) {
    return dispatch === "publish"
      ? eventValidator(message)
      : invalidDispatch(`${messageType} must be published as an event.`);
  }

  return {
    code: "core.plugin_bridge.unknown_message_type",
    message: `${messageType || "Unknown"} is not exposed to the plugin UI bridge.`,
    ok: false
  };
};

const asRecord = (value: unknown): MessageRecord | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as MessageRecord)
    : null;

const invalidDispatch = (message: string): PluginBridgeMessageValidationResult => ({
  code: "core.plugin_bridge.invalid_dispatch",
  message,
  ok: false
});
