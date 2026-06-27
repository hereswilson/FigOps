import { invalidBridgePayload } from "@core/plugin-bridge/BridgeMessageValidation";
import {
  UiPreferencesMessageTypes,
  pluginUiSizePresetValues,
  workflowIdValues
} from "@app/UiPreferences";
import {
  asRecord,
  noPayload,
  ok,
  validateFields,
  validateInOrder,
  validateOptionalEnum,
  type MessageShapeValidatorMap
} from "./BridgeValidationShared";

const sizePresets = new Set<string>(pluginUiSizePresetValues);
const workflows = new Set<string>(workflowIdValues);
const preferenceFields = new Set(["lastWorkflow", "sizePreset"]);

export const uiPreferencesRequestValidators: MessageShapeValidatorMap = {
  [UiPreferencesMessageTypes.getUiPreferences]: noPayload,
  [UiPreferencesMessageTypes.updateUiPreferences]: (message) =>
    validateFields(message, ["preferences", "type"], () =>
      validateUiPreferencesPayload(message.preferences)
    )
};

const validateUiPreferencesPayload = (value: unknown) => {
  const preferences = asRecord(value);
  if (!preferences) {
    return invalidBridgePayload("preferences must be an object.");
  }

  const unexpectedField = Object.keys(preferences).find((field) => !preferenceFields.has(field));
  if (unexpectedField) {
    return invalidBridgePayload(`preferences cannot include unexpected field ${unexpectedField}.`);
  }

  return validateInOrder([
    () => validateOptionalEnum(preferences, "lastWorkflow", workflows),
    () => validateOptionalEnum(preferences, "sizePreset", sizePresets)
  ]) ?? ok;
};
