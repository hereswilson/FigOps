import {
  invalidBridgePayload,
  type PluginBridgeMessageValidationResult
} from "@core/plugin-bridge/BridgeMessageValidation";
import { safeExternalHref } from "@core/security/TrustedContent";

export type MessageRecord = Record<string, unknown>;
export type MessageShapeValidator = (message: MessageRecord) => PluginBridgeMessageValidationResult;
export type MessageShapeValidatorMap = Record<string, MessageShapeValidator>;
export type ValidationRule = () => PluginBridgeMessageValidationResult;

export const ok = { ok: true } as const;
export const maxShortText = 500;
export const maxMediumText = 20_000;
export const maxLongText = 100_000;
export const maxImplementationSource = 250_000;

export const noPayload: MessageShapeValidator = (message) =>
  validateFields(message, ["type"], () => ok);

export const validateFields = (
  message: MessageRecord,
  allowedFields: readonly string[],
  validate: () => PluginBridgeMessageValidationResult
): PluginBridgeMessageValidationResult => {
  const allowed = new Set(allowedFields);
  const unexpectedField = Object.keys(message).find((field) => !allowed.has(field));
  if (unexpectedField) {
    return invalidBridgePayload(`${message.type} cannot include unexpected field ${unexpectedField}.`);
  }

  return validate();
};

export const validateStringField = (
  message: MessageRecord,
  fieldName: string,
  options: { readonly maxLength?: number } = {}
): PluginBridgeMessageValidationResult => {
  const value = message[fieldName];
  if (typeof value !== "string" || value.trim().length === 0) {
    return invalidBridgePayload(`${fieldName} must be a non-empty string.`);
  }

  const maxLength = options.maxLength ?? maxShortText;
  return value.length <= maxLength
    ? ok
    : invalidBridgePayload(`${fieldName} exceeds the ${maxLength} character bridge limit.`);
};

export const validateOptionalStringField = (
  message: MessageRecord,
  fieldName: string,
  options: { readonly maxLength?: number } = {}
): PluginBridgeMessageValidationResult =>
  message[fieldName] === undefined ? ok : validateStringField(message, fieldName, options);

export const validateObjectField = (
  message: MessageRecord,
  fieldName: string
): PluginBridgeMessageValidationResult =>
  asRecord(message[fieldName]) ? ok : invalidBridgePayload(`${fieldName} must be an object.`);

export const validateEnum = (
  message: MessageRecord,
  fieldName: string,
  allowedValues: ReadonlySet<string>
): PluginBridgeMessageValidationResult =>
  typeof message[fieldName] === "string" && allowedValues.has(message[fieldName])
    ? ok
    : invalidBridgePayload(`${fieldName} must be one of the allowed values.`);

export const validateOptionalEnum = (
  message: MessageRecord,
  fieldName: string,
  allowedValues: ReadonlySet<string>
): PluginBridgeMessageValidationResult =>
  message[fieldName] === undefined ? ok : validateEnum(message, fieldName, allowedValues);

export const validateTrustedUrl = (
  message: MessageRecord,
  fieldName: string
): PluginBridgeMessageValidationResult =>
  typeof message[fieldName] === "string" &&
  safeExternalHref(message[fieldName], { allowLocalhostHttp: true })
    ? ok
    : invalidBridgePayload(`${fieldName} must be a trusted HTTPS or localhost URL.`);

export const validateOptionalTrustedUrl = (
  message: MessageRecord,
  fieldName: string
): PluginBridgeMessageValidationResult =>
  message[fieldName] === undefined ? ok : validateTrustedUrl(message, fieldName);

export const validateNumberRange = (
  message: MessageRecord,
  fieldName: string,
  min: number,
  max: number
): PluginBridgeMessageValidationResult => {
  const value = message[fieldName];
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max
    ? ok
    : invalidBridgePayload(`${fieldName} must be a finite number between ${min} and ${max}.`);
};

export const validateOptionalNumberRange = (
  message: MessageRecord,
  fieldName: string,
  min: number,
  max: number
): PluginBridgeMessageValidationResult =>
  message[fieldName] === undefined ? ok : validateNumberRange(message, fieldName, min, max);

export const validatePositiveInteger = (
  message: MessageRecord,
  fieldName: string,
  max: number
): PluginBridgeMessageValidationResult => {
  const value = message[fieldName];
  return Number.isInteger(value) && Number(value) > 0 && Number(value) <= max
    ? ok
    : invalidBridgePayload(`${fieldName} must be a positive integer no larger than ${max}.`);
};

export const firstFailure = (
  results: readonly PluginBridgeMessageValidationResult[]
): PluginBridgeMessageValidationResult => results.find((result) => !result.ok) ?? ok;

export const validateInOrder = (
  rules: readonly ValidationRule[]
): PluginBridgeMessageValidationResult => {
  for (const rule of rules) {
    const result = rule();
    if (!result.ok) {
      return result;
    }
  }

  return ok;
};

export const asRecord = (value: unknown): MessageRecord | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as MessageRecord)
    : null;

export const arrayLikeLength = (value: unknown): number | null => {
  if (Array.isArray(value)) {
    return value.length;
  }

  if (ArrayBuffer.isView(value)) {
    const length = (value as { readonly length?: unknown }).length;
    return Number.isInteger(length) ? Number(length) : value.byteLength;
  }

  if (typeof value === "object" && value !== null && "length" in value) {
    const length = (value as { readonly length?: unknown }).length;
    return Number.isInteger(length) ? Number(length) : null;
  }

  return null;
};
