import { codegenFrameworkKinds } from "@core/codegen/ComponentMap";
import {
  documentationProviderKinds,
  issueTrackerProviderKinds,
  sourceControlProviderKinds
} from "@core/platform/TrackerProviderKind";
import { invalidBridgePayload } from "@core/plugin-bridge/BridgeMessageValidation";
import { safeExternalHref } from "@core/security/TrustedContent";
import { SettingsMessageTypes } from "@modules/settings-management/PublicAPI";
import {
  asRecord,
  noPayload,
  ok,
  validateFields,
  validateInOrder,
  validateOptionalEnum,
  type MessageShapeValidatorMap
} from "./BridgeValidationShared";

const trackerProviders = new Set<string>(issueTrackerProviderKinds);
const sourceControlProviders = new Set<string>(sourceControlProviderKinds);
const documentationProviders = new Set<string>(documentationProviderKinds);
const codegenFrameworks = new Set<string>(codegenFrameworkKinds);
const diagnosticTargets = new Set(["issueTracker", "sourceControl", "documentation"]);

export const settingsRequestValidators: MessageShapeValidatorMap = {
  [SettingsMessageTypes.getActiveSettings]: noPayload,
  [SettingsMessageTypes.getSettingsPanelReadModel]: noPayload,
  [SettingsMessageTypes.clearCredentials]: noPayload,
  [SettingsMessageTypes.saveSettings]: (message) =>
    validateFields(message, ["settings", "type"], () => validateSettingsPayload(message.settings)),
  [SettingsMessageTypes.validateCredentials]: (message) =>
    validateFields(message, ["settings", "type"], () => validateSettingsPayload(message.settings)),
  [SettingsMessageTypes.runConnectionDiagnostics]: (message) =>
    validateFields(message, ["settings", "target", "type"], () =>
      validateInOrder([
        () => validateSettingsPayload(message.settings),
        () => validateOptionalEnum(message, "target", diagnosticTargets)
      ])
    )
};

const validateSettingsPayload = (value: unknown) => {
  const settings = asRecord(value);
  if (!settings) {
    return invalidBridgePayload("settings must be an object.");
  }

  return validateInOrder([
    () => validateOptionalEnum(settings, "activeProvider", trackerProviders),
    () => validateOptionalEnum(settings, "activeIssueTracker", trackerProviders),
    () => validateOptionalEnum(settings, "activeSourceControl", sourceControlProviders),
    () => validateOptionalEnum(settings, "activeDocumentationProvider", documentationProviders),
    () => validateOptionalEnum(settings, "defaultFramework", codegenFrameworks),
    () => validateComponentMap(settings.componentMap),
    () => validateFieldMappings(settings.fieldMappings),
    () => validateQaSettings(settings.qa)
  ]);
};

const validateComponentMap = (value: unknown) => {
  if (value === undefined) return ok;
  const componentMap = asRecord(value);
  if (!componentMap) return invalidBridgePayload("componentMap must be an object.");
  const entries = componentMap.entries;
  if (entries === undefined) return ok;
  if (!Array.isArray(entries)) return invalidBridgePayload("componentMap.entries must be an array.");
  if (entries.length > 1_000) {
    return invalidBridgePayload("componentMap.entries exceeds the 1000 entry bridge limit.");
  }

  return ok;
};

const validateFieldMappings = (value: unknown) => {
  if (value === undefined) return ok;
  if (!Array.isArray(value)) return invalidBridgePayload("fieldMappings must be an array.");
  if (value.length > trackerProviders.size) {
    return invalidBridgePayload("fieldMappings has too many entries.");
  }

  return ok;
};

const validateQaSettings = (value: unknown) => {
  if (value === undefined) return ok;
  const qa = asRecord(value);
  if (!qa) return invalidBridgePayload("qa must be an object.");
  const allowedOrigins = qa.allowedOrigins;
  if (allowedOrigins === undefined) return ok;
  if (!Array.isArray(allowedOrigins)) {
    return invalidBridgePayload("qa.allowedOrigins must be an array.");
  }

  for (const origin of allowedOrigins) {
    if (typeof origin !== "string" || !safeExternalHref(origin, { allowLocalhostHttp: true })) {
      return invalidBridgePayload("qa.allowedOrigins contains an unsafe URL.");
    }
  }

  return ok;
};
