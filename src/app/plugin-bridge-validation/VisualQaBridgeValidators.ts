import { invalidBridgePayload } from "@core/plugin-bridge/BridgeMessageValidation";
import { VisualQaMessageTypes } from "@modules/visual-qa/PublicAPI";
import {
  arrayLikeLength,
  asRecord,
  maxLongText,
  maxMediumText,
  maxShortText,
  noPayload,
  ok,
  validateEnum,
  validateFields,
  validateInOrder,
  validateNumberRange,
  validateOptionalNumberRange,
  validateOptionalStringField,
  validateOptionalTrustedUrl,
  validatePositiveInteger,
  validateStringField,
  validateTrustedUrl,
  type MessageShapeValidatorMap
} from "./BridgeValidationShared";

const visualBaselineApprovalStatuses = new Set(["accepted", "rejected"]);

export const visualQaRequestValidators: MessageShapeValidatorMap = {
  [VisualQaMessageTypes.loadTarget]: (message) =>
    validateFields(message, ["type", "url"], () => validateTrustedUrl(message, "url")),
  [VisualQaMessageTypes.captureOverlay]: noPayload,
  [VisualQaMessageTypes.setOverlayOpacity]: (message) =>
    validateFields(message, ["opacity", "type"], () => validateNumberRange(message, "opacity", 0, 1)),
  [VisualQaMessageTypes.setOverlayPosition]: (message) =>
    validateFields(message, ["position", "type"], () => validateOverlayPosition(message.position)),
  [VisualQaMessageTypes.compareSnapshots]: (message) =>
    validateFields(
      message,
      ["allowedDifferencePercent", "baseline", "candidate", "pixelThreshold", "type"],
      () =>
        validateInOrder([
          () => validatePixelBuffer(message.baseline, "baseline"),
          () => validatePixelBuffer(message.candidate, "candidate"),
          () => validateOptionalNumberRange(message, "pixelThreshold", 0, 1),
          () => validateOptionalNumberRange(message, "allowedDifferencePercent", 0, 100)
        ])
    ),
  [VisualQaMessageTypes.approveBaseline]: (message) =>
    validateFields(message, ["comment", "status", "targetUrl", "theme", "type", "viewport"], () =>
      validateInOrder([
        () => validateEnum(message, "status", visualBaselineApprovalStatuses),
        () => validateTrustedUrl(message, "targetUrl"),
        () => validateViewport(message.viewport),
        () => validateOptionalStringField(message, "theme", { maxLength: maxShortText }),
        () => validateOptionalStringField(message, "comment", { maxLength: maxMediumText })
      ])
    ),
  [VisualQaMessageTypes.getBaselineSummary]: noPayload
};

export const visualQaEventValidators: MessageShapeValidatorMap = {
  [VisualQaMessageTypes.logMismatch]: (message) =>
    validateFields(message, ["mismatch", "type"], () => validateMismatch(message.mismatch))
};

const validateMismatch = (value: unknown) => {
  const mismatch = asRecord(value);
  if (!mismatch) return invalidBridgePayload("mismatch must be an object.");
  return validateFields(
    mismatch,
    ["itemId", "message", "overlayState", "targetUrl"],
    () =>
      validateInOrder([
        () => validateOptionalStringField(mismatch, "itemId"),
        () => validateStringField(mismatch, "message", { maxLength: maxMediumText }),
        () => validateOptionalTrustedUrl(mismatch, "targetUrl"),
        () => validateOverlayState(mismatch.overlayState)
      ])
  );
};

const validateOverlayState = (value: unknown) => {
  if (value === undefined) return ok;
  const overlay = asRecord(value);
  if (!overlay) return invalidBridgePayload("overlayState must be an object.");
  return validateFields(overlay, ["imageDataUrl", "opacity", "position"], () =>
    validateInOrder([
      () => validateOptionalStringField(overlay, "imageDataUrl", { maxLength: maxLongText }),
      () => validateNumberRange(overlay, "opacity", 0, 1),
      () => validateOverlayPosition(overlay.position)
    ])
  );
};

const validateOverlayPosition = (value: unknown) => {
  const position = asRecord(value);
  if (!position) return invalidBridgePayload("position must be an object.");
  return validateFields(position, ["x", "y"], () =>
    validateInOrder([
      () => validateNumberRange(position, "x", -100_000, 100_000),
      () => validateNumberRange(position, "y", -100_000, 100_000)
    ])
  );
};

const validateViewport = (value: unknown) => {
  const viewport = asRecord(value);
  if (!viewport) return invalidBridgePayload("viewport must be an object.");

  return validateFields(viewport, ["height", "name", "width"], () =>
    validateInOrder([
      () => validatePositiveInteger(viewport, "width", 10_000),
      () => validatePositiveInteger(viewport, "height", 10_000),
      () => validateStringField(viewport, "name", { maxLength: maxShortText })
    ])
  );
};

const validatePixelBuffer = (value: unknown, fieldName: string) => {
  const buffer = asRecord(value);
  if (!buffer) return invalidBridgePayload(`${fieldName} must be an object.`);
  const shape = validateInOrder([
    () => validatePositiveInteger(buffer, "width", 4096),
    () => validatePositiveInteger(buffer, "height", 4096)
  ]);
  if (!shape.ok) return shape;

  const dataLength = arrayLikeLength(buffer.data);
  const expectedLength = Number(buffer.width) * Number(buffer.height) * 4;
  if (dataLength === null || dataLength !== expectedLength || dataLength > 4_000_000) {
    return invalidBridgePayload(`${fieldName}.data must contain bounded RGBA pixel data.`);
  }

  for (let index = 0; index < expectedLength; index += 1) {
    const channel = (buffer.data as ArrayLike<unknown>)[index];
    if (
      typeof channel !== "number" ||
      !Number.isInteger(channel) ||
      channel < 0 ||
      channel > 255
    ) {
      return invalidBridgePayload(
        `${fieldName}.data must contain finite integer byte values.`
      );
    }
  }

  return ok;
};
