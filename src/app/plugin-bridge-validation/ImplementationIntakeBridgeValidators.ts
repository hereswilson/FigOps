import { invalidBridgePayload } from "@core/plugin-bridge/BridgeMessageValidation";
import { ImplementationIntakeMessageTypes } from "@modules/implementation-intake/PublicAPI";
import {
  asRecord,
  maxImplementationSource,
  maxMediumText,
  maxShortText,
  ok,
  noPayload,
  validateEnum,
  validateFields,
  validateInOrder,
  validateObjectField,
  validateOptionalStringField,
  validateStringField,
  type MessageShapeValidatorMap
} from "./BridgeValidationShared";

const implementationSourceKinds = new Set([
  "angular",
  "dom",
  "jsx",
  "razor",
  "react",
  "storybook",
  "svelte",
  "vue"
]);
const approvalActions = new Set(["accept-implementation", "keep-design"]);

export const implementationIntakeRequestValidators: MessageShapeValidatorMap = {
  [ImplementationIntakeMessageTypes.saveDesignComparisonBaseline]: noPayload,
  [ImplementationIntakeMessageTypes.compareImplementation]: (message) =>
    validateFields(message, ["designAst", "source", "sourceId", "sourceKind", "type"], () =>
      validateInOrder([
        () => validateObjectField(message, "designAst"),
        () => validateStringField(message, "source", { maxLength: maxImplementationSource }),
        () => validateStringField(message, "sourceId", { maxLength: maxShortText }),
        () => validateEnum(message, "sourceKind", implementationSourceKinds)
      ])
    ),
  [ImplementationIntakeMessageTypes.getComponentWorkbench]: (message) =>
    validateFields(
      message,
      ["designAst", "generatedExamples", "source", "sourceId", "sourceKind", "type"],
      () =>
        validateInOrder([
          () => validateObjectField(message, "designAst"),
          () => validateStringField(message, "source", { maxLength: maxImplementationSource }),
          () => validateStringField(message, "sourceId", { maxLength: maxShortText }),
          () => validateEnum(message, "sourceKind", implementationSourceKinds),
          () => validateGeneratedExamples(message.generatedExamples)
        ])
    ),
  [ImplementationIntakeMessageTypes.approveDesignUpdate]: (message) =>
    validateFields(message, ["action", "differenceId", "note", "type"], () =>
      validateInOrder([
        () => validateStringField(message, "differenceId", { maxLength: maxShortText }),
        () => validateEnum(message, "action", approvalActions),
        () => validateOptionalStringField(message, "note", { maxLength: 2_000 })
      ])
    )
};

const validateGeneratedExamples = (value: unknown) => {
  if (value === undefined) return ok;
  const examples = asRecord(value);
  if (!examples) return invalidBridgePayload("generatedExamples must be an object.");
  const entries = Object.entries(examples);
  if (entries.length > 100) {
    return invalidBridgePayload("generatedExamples exceeds the 100 example bridge limit.");
  }

  return entries.every(
    ([key, example]) =>
      key.length <= maxShortText &&
      typeof example === "string" &&
      example.length <= maxMediumText
  )
    ? ok
    : invalidBridgePayload(
        "generatedExamples must be a string record with bounded keys and values."
      );
};
