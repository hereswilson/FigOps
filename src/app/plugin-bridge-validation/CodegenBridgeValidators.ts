import { codegenFrameworkKinds } from "@core/codegen/ComponentMap";
import { invalidBridgePayload } from "@core/plugin-bridge/BridgeMessageValidation";
import { CodegenMessageTypes } from "@modules/code-generation/PublicAPI";
import {
  asRecord,
  noPayload,
  ok,
  validateEnum,
  validateFields,
  validateInOrder,
  validateOptionalEnum,
  validateOptionalStringField,
  validateStringField,
  maxLongText,
  maxShortText,
  type MessageShapeValidatorMap
} from "./BridgeValidationShared";

const codegenFrameworks = new Set<string>(codegenFrameworkKinds);

export const codegenRequestValidators: MessageShapeValidatorMap = {
  [CodegenMessageTypes.generateSnippet]: (message) =>
    validateFields(message, ["framework", "snapshot", "type"], () =>
      validateInOrder([
        () => validateOptionalEnum(message, "framework", codegenFrameworks),
        () => validateSnapshot(message.snapshot)
      ])
    ),
  [CodegenMessageTypes.getHandoffPreparation]: (message) =>
    validateFields(message, ["framework", "snapshot", "type"], () =>
      validateInOrder([
        () => validateOptionalEnum(message, "framework", codegenFrameworks),
        () => validateSnapshot(message.snapshot)
      ])
    ),
  [CodegenMessageTypes.getSelectionSnapshot]: noPayload,
  [CodegenMessageTypes.getDesignAst]: noPayload,
  [CodegenMessageTypes.saveLocalPreviewHandoffPackage]: (message) =>
    validateFields(
      message,
      ["artifactText", "fileName", "payloadSummary", "targetProvider", "type"],
      () =>
        validateInOrder([
          () => validateStringField(message, "artifactText", { maxLength: maxLongText }),
          () => validateStringField(message, "payloadSummary", { maxLength: maxShortText }),
          () => validateStringField(message, "fileName", { maxLength: 160 }),
          () => validateOptionalStringField(message, "targetProvider", { maxLength: 80 })
        ])
    ),
  [CodegenMessageTypes.setFramework]: (message) =>
    validateFields(message, ["framework", "type"], () =>
      validateEnum(message, "framework", codegenFrameworks)
    )
};

const validateSnapshot = (value: unknown) => {
  if (value === undefined) return ok;
  const snapshot = asRecord(value);
  if (!snapshot) return invalidBridgePayload("snapshot must be an object.");
  if (!Array.isArray(snapshot.selectedNodeIds)) {
    return invalidBridgePayload("snapshot.selectedNodeIds must be an array.");
  }
  if (!Array.isArray(snapshot.nodes)) {
    return invalidBridgePayload("snapshot.nodes must be an array.");
  }
  if (snapshot.selectedNodeIds.length > 500 || snapshot.nodes.length > 500) {
    return invalidBridgePayload("snapshot exceeds the 500 node bridge limit.");
  }
  if (!snapshot.selectedNodeIds.every((id) => typeof id === "string")) {
    return invalidBridgePayload("snapshot.selectedNodeIds must contain strings.");
  }

  return ok;
};
